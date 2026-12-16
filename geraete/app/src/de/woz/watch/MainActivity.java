package de.woz.watch;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.NetworkRequest;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.text.Layout;
import android.text.StaticLayout;
import android.text.TextPaint;
import android.util.Log;
import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.InputStream;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Locale;
import java.util.concurrent.TimeUnit;

import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.WebSocket;
import okhttp3.WebSocketListener;

/**
 * Begleiter: Gegenstelle der Uhr zum ÖPNV-Begleiter-Simulator.
 * Empfängt über die Bridge (WebSocket) Befehle: vibrate, stopVibration, speak, stopSpeech und
 * screen (Bildschirm der Uhr). Findet den Mac per UDP-Ruf (Port 47800) oder über das Intent-Extra "server".
 */
public class MainActivity extends Activity {
    static final int DISCOVERY_PORT = 47800;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private OkHttpClient client;
    private WebSocket socket;
    private boolean connected = false;
    private boolean destroyed = false;
    private String serverUrl = "";
    private SharedPreferences prefs;

    private ScreenView view;
    private Vibrator vibrator;
    private TextToSpeech tts;
    private String ttsState = "starting";
    private final Runnable autoStop = new Runnable() {
        @Override public void run() {
            if (vibrator != null) vibrator.cancel();
            send("vibration-auto-stopped", null);
            view.setStatus("Auto-stopped");
        }
    };

    private ConnectivityManager cm;
    private ConnectivityManager.NetworkCallback networkCallback;
    private WifiManager.MulticastLock multicastLock;
    private Thread discoveryThread;
    private DatagramSocket discoverySocket;

    // ---------------------------------------------------------------- Lebenszyklus

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        prefs = getSharedPreferences("woz", MODE_PRIVATE);
        view = new ScreenView(this);
        setContentView(view);
        view.setOnTouchListener(new View.OnTouchListener() {
            @Override public boolean onTouch(View v, MotionEvent e) {
                switch (e.getActionMasked()) {
                    case MotionEvent.ACTION_DOWN:
                        micDown = true; micHoldFired = false;
                        handler.removeCallbacks(micHold); handler.postDelayed(micHold, HOLD_MS);
                        return true;
                    case MotionEvent.ACTION_UP:
                        handler.removeCallbacks(micHold);
                        if (micDown && !micHoldFired) sendButton("mic", false);
                        micDown = false; return true;
                    case MotionEvent.ACTION_CANCEL:
                        handler.removeCallbacks(micHold); micDown = false; return true;
                }
                return true;
            }
        });
        vibrator = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
        client = new OkHttpClient.Builder()
                .pingInterval(10, TimeUnit.SECONDS)
                .retryOnConnectionFailure(true)
                .build();
        serverUrl = prefs.getString("serverUrl", "");
        view.setServer(serverUrl);
        ensureVolume();
        initTts();
        requestWifi();
        startDiscovery();
        handleIntent(getIntent());
        if (!serverUrl.isEmpty()) connect();
        else view.setStatus("Looking for the Mac…\nStart the simulator there");
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleIntent(intent);
    }

    /** Extras: server=ws://host:3000/ws (Mac fest vorgeben), cmd=<JSON> (Befehl direkt ausführen, zum Testen). */
    private void handleIntent(Intent intent) {
        if (intent == null) return;
        String server = intent.getStringExtra("server");
        if (server != null && !server.isEmpty() && !server.equals(serverUrl)) {
            serverUrl = server;
            prefs.edit().putString("serverUrl", serverUrl).apply();
            view.setServer(serverUrl);
            connect();
        }
        String cmd = intent.getStringExtra("cmd");
        if (cmd != null && !cmd.isEmpty()) {
            try { handleCommand(new JSONObject(cmd)); } catch (Exception e) { view.setStatus("cmd error: " + e.getMessage()); }
        }
    }

    @Override
    protected void onDestroy() {
        destroyed = true;
        handler.removeCallbacksAndMessages(null);
        try { if (socket != null) socket.close(1000, "bye"); } catch (Exception ignored) { }
        try { if (discoverySocket != null) discoverySocket.close(); } catch (Exception ignored) { }
        try { if (multicastLock != null && multicastLock.isHeld()) multicastLock.release(); } catch (Exception ignored) { }
        try { if (cm != null && networkCallback != null) cm.unregisterNetworkCallback(networkCallback); } catch (Exception ignored) { }
        try { if (vibrator != null) vibrator.cancel(); } catch (Exception ignored) { }
        try { if (tts != null) { tts.stop(); tts.shutdown(); } } catch (Exception ignored) { }
        super.onDestroy();
    }

    // ---------------------------------------------------------------- Tasten

    /** So lange beide Tasten halten = Notfall (wie HOLD_MS im Simulator). */
    private static final long HOLD_MS = 1200;
    // Tasten wie im Simulator: obere Taste = Info, untere Taste = Spracheingabe (halten und sprechen),
    // beide Tasten zusammen halten = Notfall.
    private boolean topDown = false, bottomDown = false, both = false, bothFired = false;
    private long bottomSince = 0;
    private final Runnable holdRunnable = new Runnable() {
        @Override public void run() { bothFired = true; sendButton("sos", true); }
    };

    /**
     * Obere Taste (STEM_1) = Info, untere Taste (STEM_2) = Spracheingabe, beide zusammen = Notfall.
     * Die Krone (STEM_PRIMARY) gehört dem System. Das Display antippen startet/beendet die Spracheingabe ebenfalls.
     */
    private static String buttonFor(int keyCode) {
        if (keyCode == KeyEvent.KEYCODE_STEM_1) return "info";
        if (keyCode == KeyEvent.KEYCODE_STEM_2) return "mic";
        return null;
    }

    private void sendMic(String action, long ms) {
        Log.d("WoZKey", "-> Simulator: mic " + action);
        try {
            JSONObject o = new JSONObject();
            o.put("button", "mic"); o.put("action", action); o.put("ms", ms);
            send("button", o);
        } catch (Exception ignored) { }
    }

    private boolean micDown = false, micHoldFired = false;
    private final Runnable micHold = new Runnable() {
        @Override public void run() { micHoldFired = true; sendButton("mic", true); }
    };

    private void sendButton(String button, boolean hold) {
        if (button == null) return;
        Log.d("WoZKey", "-> Simulator: " + button + (hold ? " (halten)" : ""));
        try {
            JSONObject o = new JSONObject();
            o.put("button", button);
            o.put("hold", hold);
            send("button", o);
        } catch (Exception ignored) { }
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        Log.d("WoZKey", (e.getAction() == KeyEvent.ACTION_DOWN ? "down " : "up   ") + KeyEvent.keyCodeToString(e.getKeyCode())
                + " (" + e.getKeyCode() + ") repeat=" + e.getRepeatCount() + " device=" + e.getDeviceId());
        return super.dispatchKeyEvent(e);
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        String b = buttonFor(keyCode);
        if (b == null) return super.onKeyDown(keyCode, event);
        if (event.getRepeatCount() > 0) return true;
        if ("info".equals(b)) topDown = true; else { bottomDown = true; bottomSince = event.getEventTime(); }
        if (topDown && bottomDown && !both) {
            both = true; bothFired = false;
            if ("info".equals(b)) sendMic("cancel", 0);      // untere Taste war zuerst unten: Zuhören abbrechen
            handler.removeCallbacks(holdRunnable);
            handler.postDelayed(holdRunnable, HOLD_MS);
        } else if (!both && "mic".equals(b)) {
            sendMic("down", 0);
        }
        return true;
    }

    @Override
    public boolean onKeyUp(int keyCode, KeyEvent event) {
        String b = buttonFor(keyCode);
        if (b == null) return super.onKeyUp(keyCode, event);
        boolean wasTop = topDown, wasBottom = bottomDown;
        if ("info".equals(b)) topDown = false; else bottomDown = false;
        if (both) {
            handler.removeCallbacks(holdRunnable);
            if (!topDown && !bottomDown) both = false;     // erst wenn beide wieder los sind, zählen Tasten einzeln
            return true;
        }
        if ("info".equals(b) && wasTop) sendButton("info", false);
        if ("mic".equals(b) && wasBottom) sendMic("up", event.getEventTime() - bottomSince);
        return true;
    }

    /** Krone drehen: wird (noch) nur gemeldet, damit sie später belegt werden kann. */
    @Override
    public boolean onGenericMotionEvent(MotionEvent ev) {
        if (ev.getAction() == MotionEvent.ACTION_SCROLL && (ev.getSource() & InputDevice.SOURCE_ROTARY_ENCODER) != 0) {
            float d = -ev.getAxisValue(MotionEvent.AXIS_SCROLL);
            Log.d("WoZKey", "krone gedreht " + d);
            try { JSONObject o = new JSONObject(); o.put("delta", d); send("crown", o); } catch (Exception ignored) { }
            return true;
        }
        return super.onGenericMotionEvent(ev);
    }

    // ---------------------------------------------------------------- Netzwerk

    private void requestWifi() {
        try {
            cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            NetworkRequest req = new NetworkRequest.Builder()
                    .addTransportType(NetworkCapabilities.TRANSPORT_WIFI).build();
            networkCallback = new ConnectivityManager.NetworkCallback() {
                @Override public void onAvailable(Network network) {
                    cm.bindProcessToNetwork(network);
                    handler.post(new Runnable() { @Override public void run() {
                        if (!destroyed && !connected && !serverUrl.isEmpty()) connect();
                    }});
                }
                @Override public void onLost(Network network) {
                    cm.bindProcessToNetwork(null);
                    handler.post(new Runnable() { @Override public void run() { view.setStatus("Wi-Fi lost – reconnecting"); }});
                }
            };
            cm.requestNetwork(req, networkCallback);
        } catch (Exception e) {
            view.setStatus("Wi-Fi request failed: " + e.getMessage());
        }
    }

    private void startDiscovery() {
        try {
            WifiManager wm = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            multicastLock = wm.createMulticastLock("woz-discovery");
            multicastLock.setReferenceCounted(false);
            multicastLock.acquire();
        } catch (Exception ignored) { }
        discoveryThread = new Thread(new Runnable() {
            @Override public void run() {
                try {
                    discoverySocket = new DatagramSocket(null);
                    discoverySocket.setReuseAddress(true);
                    discoverySocket.bind(new InetSocketAddress(DISCOVERY_PORT));
                    discoverySocket.setBroadcast(true);
                    byte[] buf = new byte[512];
                    while (!destroyed) {
                        DatagramPacket p = new DatagramPacket(buf, buf.length);
                        discoverySocket.receive(p);
                        try {
                            JSONObject j = new JSONObject(new String(p.getData(), 0, p.getLength(), StandardCharsets.UTF_8));
                            if ("bridge".equals(j.optString("woz"))) {
                                final String host = p.getAddress().getHostAddress();
                                final int port = j.optInt("port", 3000);
                                handler.post(new Runnable() { @Override public void run() { onBeacon(host, port); }});
                            }
                        } catch (Exception ignored) { }
                    }
                } catch (Exception ignored) { }
            }
        }, "woz-discovery");
        discoveryThread.setDaemon(true);
        discoveryThread.start();
    }

    private void onBeacon(String host, int port) {
        if (destroyed || connected) return;
        String url = "ws://" + host + ":" + port + "/ws";
        if (!url.equals(serverUrl)) {
            serverUrl = url;
            prefs.edit().putString("serverUrl", serverUrl).apply();
            view.setServer(serverUrl);
            connect();
        } else if (socket == null) {
            connect();
        }
    }

    // ---------------------------------------------------------------- WebSocket

    private void connect() {
        if (destroyed || serverUrl.isEmpty()) return;
        try { if (socket != null) socket.cancel(); } catch (Exception ignored) { }
        connected = false;
        view.setConnected(false);
        view.setStatus("Connecting…");
        String url = serverUrl.contains("role=") ? serverUrl : serverUrl + (serverUrl.contains("?") ? "&" : "?") + "role=watch";
        Request request;
        try { request = new Request.Builder().url(url.replaceFirst("^ws", "http")).build(); }
        catch (Exception e) { view.setStatus("Bad server address"); return; }
        final WebSocket[] holder = new WebSocket[1];
        holder[0] = client.newWebSocket(request, new WebSocketListener() {
            @Override public void onOpen(WebSocket webSocket, Response response) {
                handler.post(new Runnable() { @Override public void run() {
                    if (holder[0] != socket) return;
                    connected = true;
                    view.setConnected(true);
                    view.setStatus("Connected ✓");
                    sendHello();
                }});
            }
            @Override public void onMessage(WebSocket webSocket, final String text) {
                handler.post(new Runnable() { @Override public void run() {
                    if (holder[0] != socket) return;
                    try { handleCommand(new JSONObject(text)); } catch (Exception ignored) { }
                }});
            }
            @Override public void onClosed(WebSocket webSocket, int code, String reason) { onDisconnected(holder[0], "Disconnected"); }
            @Override public void onFailure(WebSocket webSocket, Throwable t, Response response) { onDisconnected(holder[0], "Can't reach server – retrying"); }
        });
        socket = holder[0];
    }

    private void onDisconnected(final WebSocket who, final String msg) {
        handler.post(new Runnable() { @Override public void run() {
            if (destroyed || who != socket) return;
            connected = false;
            socket = null;
            view.setConnected(false);
            view.setStatus(msg);
            handler.postDelayed(new Runnable() { @Override public void run() {
                if (!destroyed && !connected && socket == null) connect();
            }}, 2000);
        }});
    }

    private void send(String status, JSONObject extra) {
        try {
            JSONObject o = extra != null ? extra : new JSONObject();
            o.put("status", status);
            if (socket != null && connected) socket.send(o.toString());
        } catch (Exception ignored) { }
    }

    /** Die Uhr spricht über die Medien-Lautstärke. Ist sie stumm oder sehr leise, hört man nichts: dann auf ca. 80 % stellen. */
    private void ensureVolume() {
        try {
            AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            int max = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
            if (am.isStreamMute(AudioManager.STREAM_MUSIC)) am.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_UNMUTE, 0);
            if (am.getStreamVolume(AudioManager.STREAM_MUSIC) < max / 2) am.setStreamVolume(AudioManager.STREAM_MUSIC, Math.round(max * 0.8f), 0);
        } catch (Exception e) { Log.d("WoZ", "Lautstärke nicht gesetzt: " + e); }
    }

    private void sendHello() {
        try {
            JSONObject o = new JSONObject();
            o.put("event", "hello");
            o.put("device", Build.MANUFACTURER + " " + Build.MODEL);
            o.put("android", Build.VERSION.RELEASE);
            o.put("tts", ttsState);
            o.put("app", "screen-1");
            if (socket != null) socket.send(o.toString());
        } catch (Exception ignored) { }
    }

    // ---------------------------------------------------------------- Befehle

    private void handleCommand(JSONObject m) {
        String cmd = m.optString("cmd", "");
        switch (cmd) {
            case "vibrate": vibrate(m); break;
            case "stopVibration":
                handler.removeCallbacks(autoStop);
                if (vibrator != null) vibrator.cancel();
                send("vibration-stopped", null);
                view.setStatus("Connected ✓");
                break;
            case "speak": speak(m); break;
            case "stopSpeech":
                if (tts != null) tts.stop();
                send("speech-stopped", null);
                break;
            case "screen": view.show(m); break;
            default: break;
        }
    }

    private void vibrate(JSONObject m) {
        if (vibrator == null) return;
        JSONArray arr = m.optJSONArray("pattern");
        if (arr == null || arr.length() == 0) return;
        boolean loop = m.optBoolean("continuous", false);
        long maxMs = m.optLong("maxMs", 0);
        long[] timings = new long[arr.length() + 1];
        timings[0] = 0;   // Android-Muster beginnt mit der Pause vor dem ersten Puls
        for (int i = 0; i < arr.length(); i++) timings[i + 1] = arr.optLong(i, 0);
        handler.removeCallbacks(autoStop);
        vibrator.cancel();
        VibrationEffect effect;
        if (vibrator.hasAmplitudeControl()) {
            int[] amps = new int[timings.length];
            for (int i = 1; i < amps.length; i += 2) amps[i] = 255;
            effect = VibrationEffect.createWaveform(timings, amps, loop ? 0 : -1);
        } else {
            effect = VibrationEffect.createWaveform(timings, loop ? 0 : -1);
        }
        vibrator.vibrate(effect);
        view.setStatus(loop ? "Vibrating (loop)" : "Vibrating");
        if (loop && maxMs > 0) handler.postDelayed(autoStop, maxMs);
    }

    // Thorsten-Stimme (sherpa-onnx, Piper-Modell) – installiert über Uhr-installieren.command.
    // Ist sie nicht installiert, nimmt Android von selbst die Standard-Sprachausgabe der Uhr.
    private static final String THORSTEN_ENGINE = "com.k2fsa.sherpa.onnx.tts.engine";

    private void initTts() {
        tts = new TextToSpeech(getApplicationContext(), new TextToSpeech.OnInitListener() {
            @Override public void onInit(int status) {
                if (status != TextToSpeech.SUCCESS) ttsState = "no-engine";
                else {
                    int r = tts.setLanguage(Locale.GERMANY);
                    if (r == TextToSpeech.LANG_MISSING_DATA) ttsState = "german-missing";
                    else if (r == TextToSpeech.LANG_NOT_SUPPORTED) ttsState = "german-not-supported";
                    else ttsState = "ok";
                }
                if (connected) sendHello();
            }
        }, THORSTEN_ENGINE);
        tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String id) { handler.post(new Runnable() { @Override public void run() { send("speech-start", null); }}); }
            @Override public void onDone(String id) { handler.post(new Runnable() { @Override public void run() { send("speech-done", null); }}); }
            @Override public void onError(String id) { handler.post(new Runnable() { @Override public void run() { send("speech-error", null); }}); }
        });
    }

    private void speak(JSONObject m) {
        String text = m.optString("text", "");
        if (text.isEmpty()) return;
        if (!"ok".equals(ttsState) || tts == null) { send("speech-unavailable", null); return; }
        try {
            tts.setLanguage(Locale.forLanguageTag(m.optString("lang", "de-DE")));
            tts.setSpeechRate((float) m.optDouble("rate", 1.0));
            tts.setPitch((float) m.optDouble("pitch", 1.0));
            HashMap<String, String> params = new HashMap<>();
            params.put(TextToSpeech.Engine.KEY_PARAM_UTTERANCE_ID, "woz-" + System.currentTimeMillis());
            tts.speak(text, TextToSpeech.QUEUE_FLUSH, params);
        } catch (Exception e) {
            send("speech-error", null);
        }
    }

    // ---------------------------------------------------------------- Anzeige

    /**
     * Zeichnet den Uhr-Bildschirm nach den Figma-Frames (416 x 416, wie im Simulator): fertige Grafiken aus assets/watch,
     * Linienfarbe und Zahlen als Text darüber. Alle Maße sind Figma-Pixel und werden mit k = Breite / 416 skaliert.
     */
    static class ScreenView extends View {
        private static final int RED = Color.parseColor("#C1121C");
        // Linienfarben der MVG (wie im Simulator, netz.js). U7 und U8 sind zweifarbig: zweite Farbe unten.
        private static final java.util.Map<String, int[]> LINE_COLORS = new java.util.HashMap<>();
        static {
            LINE_COLORS.put("U1", new int[] { Color.parseColor("#52822F") });
            LINE_COLORS.put("U2", new int[] { Color.parseColor("#C4122F") });
            LINE_COLORS.put("U3", new int[] { Color.parseColor("#EC6C1C") });
            LINE_COLORS.put("U4", new int[] { Color.parseColor("#00A984") });
            LINE_COLORS.put("U5", new int[] { Color.parseColor("#BC7A00") });
            LINE_COLORS.put("U6", new int[] { Color.parseColor("#0065B0") });
            LINE_COLORS.put("U7", new int[] { Color.parseColor("#52822F"), Color.parseColor("#C4122F") });
            LINE_COLORS.put("U8", new int[] { Color.parseColor("#C4122F"), Color.parseColor("#EC6C1C") });
        }
        private static final int SIGNAL = Color.parseColor("#FFD21F");

        private JSONObject screen;          // zuletzt empfangener Bildschirm (null = noch keiner)

        // Hintergrund in Linienfarbe; bei U7/U8 schräg geteilt: unten rechts die zweite Farbe (wie die Linienschilder)
        private static void drawLineColor(Canvas c, int[] lc, int bg, int W, int H) {
            c.drawColor(bg);
            if (lc == null || lc.length < 2) return;
            Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
            p.setColor(lc[1]);
            Path t = new Path();
            t.moveTo(W, 0); t.lineTo(W, H); t.lineTo(0, H); t.close();
            c.drawPath(t, p);
        }
        private String status = "";
        private String server = "";
        private boolean connected = false;
        private final HashMap<String, Bitmap> cache = new HashMap<>();
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);

        ScreenView(Context c) { super(c); setBackgroundColor(Color.BLACK); }

        void show(JSONObject s) { screen = s; invalidate(); }
        void setStatus(String s) { status = s; invalidate(); }
        void setServer(String s) { server = s == null ? "" : s; invalidate(); }
        void setConnected(boolean c) { connected = c; invalidate(); }

        private Bitmap asset(String name) {
            Bitmap b = cache.get(name);
            if (b == null) {
                try (InputStream in = getContext().getAssets().open("watch/" + name + ".png")) {
                    b = BitmapFactory.decodeStream(in);
                } catch (Exception e) { Log.d("WoZ", "asset " + name + ": " + e); }
                if (b != null) cache.put(name, b);
            }
            return b;
        }

        private void img(Canvas c, String name, float x, float y, float w, float h, float k) {
            Bitmap b = asset(name);
            if (b != null) c.drawBitmap(b, null, new RectF(x * k, y * k, (x + w) * k, (y + h) * k), paint);
        }

        /** Fetter weißer Text; top = Oberkante der Textzeile in Figma-Pixeln (wie "top" im CSS). */
        private void text(Canvas c, String t, float x, float top, float size, float k, Paint.Align align) {
            Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
            p.setTypeface(Typeface.DEFAULT_BOLD);
            p.setTextSize(size * k);
            p.setColor(Color.WHITE);
            p.setTextAlign(align);
            c.drawText(t, x * k, top * k - p.getFontMetrics().ascent, p);
        }

        @Override
        protected void onDraw(Canvas canvas) {
            int W = getWidth(), H = getHeight();
            float k = W / 416f;
            if (screen == null) { drawIdle(canvas, W, H, k); return; }

            String face = screen.optString("face", "idle");
            String line = screen.optString("line", "");
            int[] lc = LINE_COLORS.get(line);
            int bg = lc != null ? lc[0] : Color.BLACK;
            String num = screen.isNull("num") ? "" : String.valueOf(screen.optInt("num"));
            canvas.drawColor(Color.BLACK);

            switch (face) {
                case "idle":       img(canvas, "idle", 0, 0, 416, 416, k); break;
                case "info":       img(canvas, "info", 0, 0, 416, 416, k); break;
                case "aussteigen": img(canvas, "aussteigen", 0, 0, 416, 416, k); break;
                case "sprache":    img(canvas, "spracheingabe", 0, 0, 416, 416, k); break;
                case "einsteigen":
                    drawLineColor(canvas, lc, bg, W, H);
                    text(canvas, line, 208, 177, 160, k, Paint.Align.CENTER);
                    img(canvas, "icon-einsteigen", 121, 43, 161, 144, k);
                    break;
                case "umsteigenHst":
                    drawLineColor(canvas, lc, bg, W, H);
                    text(canvas, line, 208, 177, 160, k, Paint.Align.CENTER);
                    img(canvas, "icon-umsteigen", 143, 62, 129, 115, k);
                    break;
                case "umsteigenFz":
                    drawLineColor(canvas, lc, bg, W, H);
                {   // Pfeil und Zahl zusammen mittig (auch bei zweistelligen Zahlen)
                    Paint np = new Paint(Paint.ANTI_ALIAS_FLAG);
                    np.setTypeface(Typeface.DEFAULT_BOLD); np.setTextSize(116 * k);
                    float numW = np.measureText(num) / k, gap = 18, x0 = 208 - (99 + gap + numW) / 2;
                    img(canvas, "icon-umsteigen", x0, 68, 99, 88, k);
                    text(canvas, num, x0 + 99 + gap, 46, 116, k, Paint.Align.LEFT);
                }
                    text(canvas, line, 208, 177, 160, k, Paint.Align.CENTER);
                    break;
                case "aussteigenFz":
                    text(canvas, num, 208, 273, 96, k, Paint.Align.CENTER);
                    img(canvas, "icon-aussteigen", 112, 37, 191, 236, k);
                    break;
                case "notfall": {
                    Paint ring = new Paint(Paint.ANTI_ALIAS_FLAG);
                    ring.setStyle(Paint.Style.STROKE); ring.setStrokeWidth(24 * k); ring.setColor(RED);
                    canvas.drawCircle(W / 2f, H / 2f, (208 - 12) * k, ring);
                    // wie im Simulator: SOS und Glocke ca. 75 % der Figma-Größe, mittig im Ring (Ring 24 px)
                    text(canvas, "SOS", 208, 24 + 178, 108, k, Paint.Align.CENTER);
                    img(canvas, "icon-notfall", 24 + 108, 24 + 50, 152, 120, k);
                    break;
                }
                default: break;
            }

            if (!connected) {     // kleiner Hinweis oben, wenn die Uhr den Mac verloren hat
                Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
                p.setTypeface(Typeface.DEFAULT_BOLD); p.setTextSize(20 * k); p.setColor(SIGNAL); p.setTextAlign(Paint.Align.CENTER);
                canvas.drawText("keine Verbindung", W / 2f, 28 * k, p);
            }
        }

        private void drawIdle(Canvas canvas, int W, int H, float k) {
            canvas.drawColor(Color.BLACK);
            TextPaint tp = new TextPaint(Paint.ANTI_ALIAS_FLAG);
            int textW = (int) (W * 0.76f);
            StaticLayout t = lay("Begleiter", 40 * k, Color.WHITE, true, textW);
            StaticLayout s = lay(status.isEmpty() ? " " : status, 24 * k, Color.parseColor("#9AA3AD"), false, textW);
            StaticLayout u = lay(server.isEmpty() ? " " : server.replace("ws://", "").replace("/ws", ""), 18 * k, Color.parseColor("#5C6670"), false, textW);
            float gap = 12 * k;
            float y = (H - (t.getHeight() + gap + s.getHeight() + gap + u.getHeight())) / 2f;
            for (StaticLayout l : new StaticLayout[] { t, s, u }) {
                canvas.save(); canvas.translate((W - textW) / 2f, y); l.draw(canvas); canvas.restore();
                y += l.getHeight() + gap;
            }
        }

        private StaticLayout lay(String text, float sizePx, int color, boolean bold, int width) {
            TextPaint p = new TextPaint(Paint.ANTI_ALIAS_FLAG);   // eigener Paint je Textblock
            p.setTypeface(bold ? Typeface.DEFAULT_BOLD : Typeface.DEFAULT);
            p.setTextSize(sizePx);
            p.setColor(color);
            return new StaticLayout(text, p, width, Layout.Alignment.ALIGN_CENTER, 1.05f, 0f, false);
        }
    }
}
