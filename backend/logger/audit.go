package logger

import (
	"fmt"
	"log"
	"os"
	"sync"
	"time"
)

const (
	logFilePath = "audit.log"
	maxLogSize  = 5 * 1024 * 1024 // 5 MB
)

var (
	auditLogger *log.Logger
	logFile     *os.File
	mu          sync.Mutex
)

func InitAuditLogger() {
	openLogFile()
}

func openLogFile() {
	var err error
	logFile, err = os.OpenFile(logFilePath, os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0666)
	if err != nil {
		log.Fatalf("Failed to open audit log file: %v", err)
	}
	auditLogger = log.New(logFile, "", 0) // No prefix, no default flags to format it our way
}

func LogAdminAction(role, action, path string) {
	mu.Lock()
	defer mu.Unlock()

	checkLogSize()

	timestamp := time.Now().Format("2006-01-02 15:04:05")
	logEntry := fmt.Sprintf("[%s] Role: %s | Action: %s | Path: %s\n", timestamp, role, action, path)

	if auditLogger != nil {
		auditLogger.Print(logEntry)
	}
}

func checkLogSize() {
	if logFile == nil {
		return
	}

	info, err := logFile.Stat()
	if err != nil {
		log.Printf("Error getting audit log file info: %v", err)
		return
	}

	if info.Size() > maxLogSize {
		// Close current file
		logFile.Close()

		// Rename to .old
		oldFilePath := logFilePath + ".old"
		os.Remove(oldFilePath) // remove old backup if exists
		os.Rename(logFilePath, oldFilePath)

		// Reopen new file
		openLogFile()
		auditLogger.Printf("[%s] Audit log rotated.\n", time.Now().Format("2006-01-02 15:04:05"))
	}
}
