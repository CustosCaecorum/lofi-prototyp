-- Begleiter-Simulator: startet die Bridge und öffnet den Simulator. Die App bleibt offen, solange er läuft.
-- Nochmal öffnen (Dock): Fenster wieder zeigen. Beenden (Dock → Beenden oder ⌘Q): Bridge stoppen.
on helper(cmd)
	set appDir to POSIX path of (path to me)
	set sh to appDir & "../geraete/simulator-app.sh"
	return do shell script "/bin/zsh " & quoted form of sh & " " & cmd
end helper
on run
	try
		helper("start")
	on error errText
		display dialog errText with title "Begleiter-Simulator" buttons {"OK"} default button 1 with icon caution
		quit
	end try
end run
on reopen
	try
		helper("open")
	end try
end reopen
on quit
	try
		helper("stop")
	end try
	continue quit
end quit
