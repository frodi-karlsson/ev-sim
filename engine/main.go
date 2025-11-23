package main

import (
	"database/sql"
	"fmt"
	"log/slog"
	"os"
	"time"

	"ev-sim-engine/simulator"

	_ "github.com/lib/pq"
)

const TickRate = 1 * time.Second

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	slog.SetDefault(logger)

	connStr := fmt.Sprintf("host=%s port=%s user=%s password=%s dbname=%s sslmode=disable",
		getEnv("DB_HOST", "postgres-db"),
		"5432",
		os.Getenv("POSTGRES_USER"),
		os.Getenv("POSTGRES_PASSWORD"),
		os.Getenv("POSTGRES_DB"),
	)

	slog.Info("Engine starting", "status", "connecting_db", "host", getEnv("DB_HOST", "postgres-db"))

	db, err := sql.Open("postgres", connStr)
	if err != nil {
		slog.Error("Failed to open database connection", "error", err)
		os.Exit(1)
	}
	defer db.Close()

	for {
		if err := db.Ping(); err == nil {
			slog.Info("Connected to database", "type", "postgres+postgis")
			break
		}
		slog.Info("Waiting for database...", "retry_in", "2s")
		time.Sleep(2 * time.Second)
	}

	sim := simulator.NewSimulator(db)

	ticker := time.NewTicker(TickRate)
	defer ticker.Stop()

	slog.Info("Simulation Loop Started", "tick_rate", TickRate.String())

	for range ticker.C {
		if err := sim.Tick(); err != nil {
			slog.Error("Simulation tick failed", "error", err)
		}
	}
}

func getEnv(key, fallback string) string {
	if value, exists := os.LookupEnv(key); exists {
		return value
	}
	return fallback
}
