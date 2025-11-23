package simulator_test

import (
	"context"
	"database/sql"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"testing"
	"time"

	"ev-sim-engine/simulator"

	_ "github.com/lib/pq"
	"github.com/testcontainers/testcontainers-go"
	"github.com/testcontainers/testcontainers-go/modules/postgres"
	"github.com/testcontainers/testcontainers-go/wait"
)

func TestSimulator(t *testing.T) {
	ctx := context.Background()
	db, teardown := setupTestDB(ctx, t)
	defer teardown()

	sim := simulator.NewSimulator(db)

	resetDB := func() {
		_, err := db.Exec("TRUNCATE TABLE devices")
		if err != nil {
			t.Fatalf("Failed to reset DB: %v", err)
		}
	}

	// Should drain battery by 1% if idle
	t.Run("DecayLogic", func(t *testing.T) {
		resetDB()
		_, err := db.Exec(`
			INSERT INTO devices (name, charge, is_charging, location)
			VALUES ('Car A', 50, false, ST_GeographyFromText('POINT(-122.4 37.7)'))
		`)
		if err != nil {
			t.Fatal(err)
		}

		if err := sim.Tick(); err != nil {
			t.Fatal(err)
		}

		var charge float64
		db.QueryRow("SELECT charge FROM devices").Scan(&charge)
		if charge != 49 {
			t.Errorf("Expected 49, got %f", charge)
		}
	})

	// Should increase battery by 1% if charging
	t.Run("ChargingLogic", func(t *testing.T) {
		resetDB()
		_, err := db.Exec(`
			INSERT INTO devices (name, charge, is_charging, location)
			VALUES ('Car A', 50, true, ST_GeographyFromText('POINT(-122.4 37.7)'))
		`)
		if err != nil {
			t.Fatal(err)
		}

		if err := sim.Tick(); err != nil {
			t.Fatal(err)
		}

		var charge float64
		db.QueryRow("SELECT charge FROM devices").Scan(&charge)
		if charge != 51 {
			t.Errorf("Expected 51, got %f", charge)
		}
	})

	// Should start charging if battery < 20% and grid is empty
	t.Run("Optimizer_StartsCritical", func(t *testing.T) {
		resetDB()
		_, err := db.Exec(`
			INSERT INTO devices (name, charge, is_charging, location)
			VALUES ('Car Low', 10, false, ST_GeographyFromText('POINT(-122.4 37.7)'))
		`)
		if err != nil {
			t.Fatal(err)
		}

		if err := sim.Tick(); err != nil {
			t.Fatal(err)
		}

		var isCharging bool
		db.QueryRow("SELECT is_charging FROM devices").Scan(&isCharging)
		if !isCharging {
			t.Error("Expected device to start charging")
		}
	})

	// Should NOT start charging if battery < 20% BUT grid is full (5 chargers)
	t.Run("Optimizer_RespectsGridLimit", func(t *testing.T) {
		resetDB()
		for i := 0; i < 5; i++ {
			_, err := db.Exec(`
				INSERT INTO devices (name, charge, is_charging, location)
				VALUES ($1, 50, true, ST_GeographyFromText('POINT(-122.4 37.7)'))
			`, "Charger")
			if err != nil {
				t.Fatal(err)
			}
		}

		_, err := db.Exec(`
			INSERT INTO devices (name, charge, is_charging, location)
			VALUES ('Victim', 10, false, ST_GeographyFromText('POINT(-122.4 37.7)'))
		`)
		if err != nil {
			t.Fatal(err)
		}

		if err := sim.Tick(); err != nil {
			t.Fatal(err)
		}

		var isCharging bool
		err = db.QueryRow("SELECT is_charging FROM devices WHERE name='Victim'").Scan(&isCharging)
		if isCharging {
			t.Error("Optimizer ignored grid limit! Started charging despite 5 active neighbors.")
		}
	})

	// Should stop charging when reaching 100%
	t.Run("Cutoff_StopsAt100", func(t *testing.T) {
		resetDB()
		_, err := db.Exec(`
			INSERT INTO devices (name, charge, is_charging, location)
			VALUES ('FullCar', 100, true, ST_GeographyFromText('POINT(-122.4 37.7)'))
		`)
		if err != nil {
			t.Fatal(err)
		}

		if err := sim.Tick(); err != nil {
			t.Fatal(err)
		}

		var isCharging bool
		db.QueryRow("SELECT is_charging FROM devices").Scan(&isCharging)
		if isCharging {
			t.Error("Expected device to stop charging at 100%")
		}
	})
}

func setupTestDB(ctx context.Context, t *testing.T) (*sql.DB, func()) {
	t.Helper()

	os.Setenv("TESTCONTAINERS_RYUK_DISABLED", "true")

	container, err := postgres.Run(ctx,
		"docker.io/postgis/postgis:16-3.4",
		postgres.WithDatabase("testdb"),
		postgres.WithUsername("testuser"),
		postgres.WithPassword("testpass"),
		testcontainers.WithWaitStrategy(
			wait.ForLog("database system is ready to accept connections").
				WithOccurrence(2).
				WithStartupTimeout(5*time.Minute),
		),
	)
	if err != nil {
		t.Fatalf("Failed to start container: %v", err)
	}

	connStr, err := container.ConnectionString(ctx, "sslmode=disable")
	if err != nil {
		container.Terminate(ctx)
		t.Fatalf("Failed to get connection string: %v", err)
	}

	db, err := sql.Open("postgres", connStr)
	if err != nil {
		container.Terminate(ctx)
		t.Fatalf("Failed to open db connection: %v", err)
	}

	migrationDir := "../../migrations"
	files, err := os.ReadDir(migrationDir)
	if err != nil {
		db.Close()
		container.Terminate(ctx)
		t.Fatalf("Failed to read migrations directory: %v", err)
	}

	// there's a DATEISO-name convention, so we sort to ensure correct order
	sort.Slice(files, func(i, j int) bool {
		return files[i].Name() < files[j].Name()
	})

	for _, file := range files {
		if !strings.HasSuffix(file.Name(), ".sql") {
			continue
		}

		path := filepath.Join(migrationDir, file.Name())
		content, err := os.ReadFile(path)
		if err != nil {
			db.Close()
			container.Terminate(ctx)
			t.Fatalf("Failed to read migration file %s: %v", file.Name(), err)
		}

		if _, err := db.Exec(string(content)); err != nil {
			db.Close()
			container.Terminate(ctx)
			t.Fatalf("Failed to apply migration %s: %v", file.Name(), err)
		}
	}

	return db, func() {
		db.Close()
		container.Terminate(ctx)
	}
}
