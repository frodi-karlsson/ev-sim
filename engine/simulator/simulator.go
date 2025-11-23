package simulator

import (
	"database/sql"
	"fmt"
	"log/slog"
	"strings"
)

type Simulator struct {
	DB                 *sql.DB
	GridSize           float64
	CriticalCharge     int
	MaxChargersPerGrid int
}

// NewSimulator creates a new instance with default defaults
func NewSimulator(db *sql.DB) *Simulator {
	return &Simulator{
		DB:                 db,
		GridSize:           0.01, // Roughly 1km chunks
		CriticalCharge:     20,   // %
		MaxChargersPerGrid: 5,
	}
}

// Tick runs one iteration of the simulation
func (s *Simulator) Tick() error {
	// 1. DECAY STEP
	// Drain 1% from any device that is NOT charging
	_, err := s.DB.Exec(`
		UPDATE devices
		SET charge = GREATEST(0, charge - 1)
		WHERE is_charging = false AND charge > 0;
	`)
	if err != nil {
		return fmt.Errorf("decay error: %w", err)
	}

	// 2. CHARGING STEP
	// Charge 1% for any device that IS charging
	_, err = s.DB.Exec(`
		UPDATE devices
		SET charge = LEAST(100, charge + 1)
		WHERE is_charging = true AND charge < 100;
	`)
	if err != nil {
		return fmt.Errorf("charging step error: %w", err)
	}

	// 3. OPTIMIZER: START CHARGING
	// Uses the s.GridSize and s.CriticalCharge configs dynamically
	query := fmt.Sprintf(`
		WITH GridLoad AS (
			SELECT
				ST_SnapToGrid(location::geometry, %f, %f) as cell,
				COUNT(*) as active_chargers
			FROM devices
			WHERE is_charging = true
			GROUP BY cell
		)
		UPDATE devices d
		SET is_charging = true
		FROM (
			SELECT d.id
			FROM devices d
			LEFT JOIN GridLoad g ON g.cell = ST_SnapToGrid(d.location::geometry, %f, %f)
			WHERE d.is_charging = false
			  AND d.charge < %d
			  AND COALESCE(g.active_chargers, 0) < %d
		) as candidates
		WHERE d.id = candidates.id
		RETURNING d.id;
	`, s.GridSize, s.GridSize, s.GridSize, s.GridSize, s.CriticalCharge, s.MaxChargersPerGrid)

	rows, err := s.DB.Query(query)
	if err != nil {
		return fmt.Errorf("optimizer error: %w", err)
	}
	defer rows.Close()

	var startedIDs []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err == nil {
			startedIDs = append(startedIDs, id)
		}
	}
	if len(startedIDs) > 0 {
		slog.Info("Charging Started",
			"count", len(startedIDs),
			"device_ids", strings.Join(startedIDs, ","),
			"reason", "critical_battery",
		)
	}

	// 4. CUTOFF: STOP CHARGING
	rowsStop, err := s.DB.Query(`
		UPDATE devices
		SET is_charging = false
		WHERE charge >= 100 AND is_charging = true
		RETURNING id;
	`)
	if err != nil {
		return fmt.Errorf("cutoff error: %w", err)
	}
	defer rowsStop.Close()

	var stoppedIDs []string
	for rowsStop.Next() {
		var id string
		if err := rowsStop.Scan(&id); err == nil {
			stoppedIDs = append(stoppedIDs, id)
		}
	}
	if len(stoppedIDs) > 0 {
		slog.Info("Charging Finished",
			"count", len(stoppedIDs),
			"device_ids", strings.Join(stoppedIDs, ","),
			"reason", "battery_full",
		)
	}

	return nil
}
