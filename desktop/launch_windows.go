//go:build windows

package main

import (
	"log"
	"os"
	"os/exec"
	"path/filepath"
	"syscall"
)

func openAppWindow(url string, dataDir string) (*exec.Cmd, bool) {
	profileDir := filepath.Join(dataDir, ".window-profile")
	_ = os.MkdirAll(profileDir, 0o755)

	candidates := []string{
		filepath.Join(os.Getenv("ProgramFiles(x86)"), "Microsoft", "Edge", "Application", "msedge.exe"),
		filepath.Join(os.Getenv("ProgramFiles"), "Microsoft", "Edge", "Application", "msedge.exe"),
		filepath.Join(os.Getenv("ProgramFiles"), "Google", "Chrome", "Application", "chrome.exe"),
		filepath.Join(os.Getenv("ProgramFiles(x86)"), "Google", "Chrome", "Application", "chrome.exe"),
		filepath.Join(os.Getenv("LocalAppData"), "Google", "Chrome", "Application", "chrome.exe"),
	}

	for _, bin := range candidates {
		if bin == "" {
			continue
		}
		if _, err := os.Stat(bin); err == nil {
			cmd := exec.Command(
				bin,
				"--app="+url,
				"--user-data-dir="+profileDir,
				"--window-size=1480,940",
				"--disable-extensions",
				"--no-first-run",
				"--no-default-browser-check",
			)
			cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
			if err := cmd.Start(); err == nil {
				log.Printf("Launching app window: %s (pid=%d)", bin, cmd.Process.Pid)
				return cmd, true
			} else {
				log.Printf("Failed to launch %s: %v", bin, err)
			}
		}
	}

	log.Printf("No Edge/Chrome executable found; falling back to rundll32 default browser for %s", url)
	fallback := exec.Command("rundll32", "url.dll,FileProtocolHandler", url)
	fallback.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
	_ = fallback.Start()
	return nil, false
}

func openNativePath(target string) error {
	cmd := exec.Command("cmd", "/C", "start", "", target)
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
	return cmd.Start()
}
