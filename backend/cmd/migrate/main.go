package main

import (
	"log/slog"
	"os"

	"interactive-map/config"
	"interactive-map/db"
)

func main() {
	slog.SetDefault(slog.New(slog.NewJSONHandler(os.Stdout, nil)))
	if len(os.Args) != 2 || os.Args[1] != "down" {
		slog.Error("Usage: migrate down (take a backup first)")
		os.Exit(2)
	}
	cfg, err := config.Load()
	if err != nil {
		slog.Error("Invalid configuration", "error", err)
		os.Exit(1)
	}
	database, err := db.Open(cfg)
	if err != nil {
		slog.Error("Database unavailable", "error", err)
		os.Exit(1)
	}
	if err := db.RollbackLast(database); err != nil {
		slog.Error("Rollback failed", "error", err)
		os.Exit(1)
	}
	slog.Info("Rolled back one schema version")
}
