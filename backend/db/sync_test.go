package db

import (
	"os"
	"path/filepath"
	"testing"
)

func writeTestFile(t *testing.T, path, contents string) {
	t.Helper()
	if err := os.WriteFile(path, []byte(contents), 0o600); err != nil {
		t.Fatal(err)
	}
}

func TestDiscoverFloorsUsesContinuousStageFiles(t *testing.T) {
	directory := t.TempDir()
	writeTestFile(t, filepath.Join(directory, "stage2.svg"), "<svg/>")
	writeTestFile(t, filepath.Join(directory, "stage1.svg"), "<svg/>")
	writeTestFile(t, filepath.Join(directory, "notes.txt"), "ignored")
	floors, err := discoverFloors(directory)
	if err != nil {
		t.Fatal(err)
	}
	if len(floors) != 2 || floors[0].Number != 1 || floors[1].ImagePath != "/assets/stages/stage2.svg" {
		t.Fatalf("unexpected floors: %#v", floors)
	}
	if err := os.Remove(filepath.Join(directory, "stage2.svg")); err != nil {
		t.Fatal(err)
	}
	writeTestFile(t, filepath.Join(directory, "stage3.svg"), "<svg/>")
	if _, err := discoverFloors(directory); err == nil {
		t.Fatal("accepted a gap in floor numbering")
	}
}

func TestReadAdminCredentials(t *testing.T) {
	path := filepath.Join(t.TempDir(), "admins.txt")
	writeTestFile(t, path, "# names are audit identities\nAlice Smith: A7!b9@C2#d4$\nBob: Z9@x8#W7$v6%\n")
	credentials, err := readAdminCredentials(path)
	if err != nil {
		t.Fatal(err)
	}
	if len(credentials) != 2 || credentials[0].name != "Alice Smith" || credentials[1].name != "Bob" {
		t.Fatalf("unexpected credential identities: %d", len(credentials))
	}
	writeTestFile(t, path, "Alice: A7!b9@C2#d4$\nAlice: Z9@x8#W7$v6%\n")
	if _, err := readAdminCredentials(path); err == nil {
		t.Fatal("accepted duplicate admin identity")
	}
	writeTestFile(t, path, "Alice: A7!b9@C2#d4$\nBob: A7!b9@C2#d4$\n")
	if _, err := readAdminCredentials(path); err == nil {
		t.Fatal("accepted duplicate admin password")
	}
}

func TestFloorAndAdminSynchronization(t *testing.T) {
	database := integrationDB(t)
	if err := migrate(database); err != nil {
		t.Fatal(err)
	}
	directory := t.TempDir()
	writeTestFile(t, filepath.Join(directory, "stage1.svg"), "<svg/>")
	writeTestFile(t, filepath.Join(directory, "stage2.svg"), "<svg/>")
	if err := syncFloors(database, directory); err != nil {
		t.Fatal(err)
	}
	var floorCount int64
	if err := database.Table("floors").Count(&floorCount).Error; err != nil || floorCount != 2 {
		t.Fatalf("floor count = %d, error = %v", floorCount, err)
	}
	writeTestFile(t, filepath.Join(directory, "stage3.svg"), "<svg/>")
	if err := syncFloors(database, directory); err != nil {
		t.Fatal(err)
	}
	if err := database.Table("floors").Count(&floorCount).Error; err != nil || floorCount != 3 {
		t.Fatalf("expanded floor count = %d, error = %v", floorCount, err)
	}
	if err := database.Exec("INSERT INTO nodes(id,floor_id,name,type,x,y) VALUES ('40000000-0000-4000-8000-000000000001',3,'Protected floor','turn',10,10)").Error; err != nil {
		t.Fatal(err)
	}
	if err := os.Remove(filepath.Join(directory, "stage3.svg")); err != nil {
		t.Fatal(err)
	}
	if err := syncFloors(database, directory); err == nil {
		t.Fatal("removed a floor that still contains nodes")
	}

	passwordFile := filepath.Join(t.TempDir(), "admins.txt")
	writeTestFile(t, passwordFile, "Alice: A7!b9@C2#d4$\n")
	if err := syncAdmins(database, passwordFile); err != nil {
		t.Fatal(err)
	}
	var version uint
	if err := database.Table("admins").Where("name = ?", "Alice").Pluck("credential_version", &version).Error; err != nil || version != 1 {
		t.Fatalf("credential version = %d, error = %v", version, err)
	}
	writeTestFile(t, passwordFile, "Alice: N6^m5&L4*k3!\n")
	if err := syncAdmins(database, passwordFile); err != nil {
		t.Fatal(err)
	}
	if err := database.Table("admins").Where("name = ?", "Alice").Pluck("credential_version", &version).Error; err != nil || version != 2 {
		t.Fatalf("updated credential version = %d, error = %v", version, err)
	}
	writeTestFile(t, passwordFile, "Bob: Z9@x8#W7$v6%\n")
	if err := syncAdmins(database, passwordFile); err != nil {
		t.Fatal(err)
	}
	var aliceCount int64
	if err := database.Table("admins").Where("name = ?", "Alice").Count(&aliceCount).Error; err != nil || aliceCount != 0 {
		t.Fatalf("removed admin count = %d, error = %v", aliceCount, err)
	}
}
