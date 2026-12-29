//go:build !windows

package main

import (
	"os/exec"
	"runtime"
)

func openAppWindow(url string, _ string) (*exec.Cmd, bool) {
	var cmd *exec.Cmd
	if runtime.GOOS == "darwin" {
		cmd = exec.Command("open", url)
	} else {
		cmd = exec.Command("xdg-open", url)
	}
	_ = cmd.Start()
	return nil, false
}

func openNativePath(target string) error {
	if runtime.GOOS == "darwin" {
		return exec.Command("open", target).Start()
	}
	return exec.Command("xdg-open", target).Start()
}
