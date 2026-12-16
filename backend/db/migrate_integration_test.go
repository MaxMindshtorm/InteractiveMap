package db

import (
	"errors"
	"os"
	"strings"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgconn"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

func integrationDB(t *testing.T) *gorm.DB {
	t.Helper()
	dsn := os.Getenv("TEST_DATABASE_DSN")
	if dsn == "" {
		t.Skip("TEST_DATABASE_DSN not set")
	}
	root, err := gorm.Open(postgres.New(postgres.Config{DSN: dsn, PreferSimpleProtocol: true}), &gorm.Config{})
	if err != nil {
		t.Fatal(err)
	}
	schema := "test_" + strings.ReplaceAll(uuid.NewString(), "-", "")
	if err := root.Exec("CREATE SCHEMA " + schema).Error; err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if err := root.Exec("DROP SCHEMA " + schema + " CASCADE").Error; err != nil {
			t.Error(err)
		}
	})
	database, err := gorm.Open(postgres.New(postgres.Config{DSN: dsn + " search_path=" + schema, PreferSimpleProtocol: true}), &gorm.Config{})
	if err != nil {
		t.Fatal(err)
	}
	return database
}

func TestMigrationLegacyUpgradeAndRollback(t *testing.T) {
	database := integrationDB(t)
	if err := database.Exec("CREATE TABLE schema_migrations (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())").Error; err != nil {
		t.Fatal(err)
	}
	base, err := migrations.ReadFile("migrations/001_base.sql")
	if err != nil {
		t.Fatal(err)
	}
	if err := database.Exec(string(base)).Error; err != nil {
		t.Fatal(err)
	}
	if err := database.Exec("INSERT INTO schema_migrations(version) VALUES ('001_base.sql')").Error; err != nil {
		t.Fatal(err)
	}
	fixture, err := os.ReadFile("testdata/legacy.sql")
	if err != nil {
		t.Fatal(err)
	}
	if err := database.Exec(string(fixture)).Error; err != nil {
		t.Fatal(err)
	}
	if err := migrate(database); err != nil {
		t.Fatal(err)
	}
	var edges int64
	if err := database.Table("edges").Count(&edges).Error; err != nil {
		t.Fatal(err)
	}
	if edges != 2 {
		t.Fatalf("edges after dedup: %d", edges)
	}
	var nodeID string
	if err := database.Raw("SELECT node_id::text FROM specialists LIMIT 1").Scan(&nodeID).Error; err != nil {
		t.Fatal(err)
	}
	if nodeID != "00000000-0000-4000-8000-000000000001" {
		t.Fatal("specialist mapped to wrong node")
	}
	if err := database.Exec("INSERT INTO edges(node_a_id,node_b_id,weight,kind) VALUES ('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000001',5,'walk')").Error; err == nil {
		t.Fatal("reverse duplicate accepted")
	}
	if err := database.Exec("UPDATE nodes SET type='turn' WHERE id='00000000-0000-4000-8000-000000000003'").Error; err == nil {
		t.Fatal("portal-breaking node update accepted")
	} else {
		var pgErr *pgconn.PgError
		if !errors.As(err, &pgErr) || pgErr.Code != "P2001" {
			t.Fatalf("portal conflict code = %v", err)
		}
	}
	var steps int64
	if err := database.Table("schema_migrations").Where("version > ?", "001_base.sql").Count(&steps).Error; err != nil {
		t.Fatal(err)
	}
	for range steps {
		if err := RollbackLast(database); err != nil {
			t.Fatal(err)
		}
	}
	var addedColumns int64
	if err := database.Raw(`SELECT count(*) FROM information_schema.columns WHERE table_schema=current_schema() AND table_name='edges' AND column_name IN ('kind','is_active')`).Scan(&addedColumns).Error; err != nil {
		t.Fatal(err)
	}
	if addedColumns != 0 {
		t.Fatalf("rollback left %d version-002 edge columns", addedColumns)
	}
	if err := migrate(database); err != nil {
		t.Fatal(err)
	}
}

func TestMigrationRejectsConflictingReversePair(t *testing.T) {
	database := integrationDB(t)
	if err := database.Exec("CREATE TABLE schema_migrations (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())").Error; err != nil {
		t.Fatal(err)
	}
	base, _ := migrations.ReadFile("migrations/001_base.sql")
	if err := database.Exec(string(base)).Error; err != nil {
		t.Fatal(err)
	}
	if err := database.Exec("INSERT INTO schema_migrations(version) VALUES ('001_base.sql')").Error; err != nil {
		t.Fatal(err)
	}
	fixture, _ := os.ReadFile("testdata/legacy.sql")
	if err := database.Exec(string(fixture)).Error; err != nil {
		t.Fatal(err)
	}
	if err := database.Exec("UPDATE edges SET weight=6 WHERE id='00000000-0000-4000-8000-000000000012'").Error; err != nil {
		t.Fatal(err)
	}
	if err := migrate(database); err == nil || !strings.Contains(err.Error(), "Conflicting reverse edges") {
		t.Fatalf("expected conflict report, got %v", err)
	}
}

func TestMigrationRejectsAmbiguousSpecialistCabinet(t *testing.T) {
	database := integrationDB(t)
	if err := database.Exec("CREATE TABLE schema_migrations (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())").Error; err != nil {
		t.Fatal(err)
	}
	base, _ := migrations.ReadFile("migrations/001_base.sql")
	if err := database.Exec(string(base)).Error; err != nil {
		t.Fatal(err)
	}
	if err := database.Exec("INSERT INTO schema_migrations(version) VALUES ('001_base.sql')").Error; err != nil {
		t.Fatal(err)
	}
	fixture, _ := os.ReadFile("testdata/legacy.sql")
	if err := database.Exec(string(fixture)).Error; err != nil {
		t.Fatal(err)
	}
	if err := database.Exec("INSERT INTO nodes(id,floor_id,name,type,x,y) VALUES ('00000000-0000-4000-8000-000000000005',2,'Cabinet A','cabinet',50,50)").Error; err != nil {
		t.Fatal(err)
	}
	if err := migrate(database); err == nil || !strings.Contains(err.Error(), "Ambiguous specialist cabinet mapping") {
		t.Fatalf("expected ambiguous cabinet report, got %v", err)
	}
}
