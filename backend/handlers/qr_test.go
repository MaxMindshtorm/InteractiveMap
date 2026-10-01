package handlers

import (
	"net/url"
	"testing"

	"github.com/google/uuid"
)

func TestQRDestinationUsesConfiguredHTTPSOrigin(t *testing.T) {
	base, err := url.Parse("https://maps.example.test")
	if err != nil {
		t.Fatal(err)
	}
	id := uuid.MustParse("10000000-0000-4000-8000-000000000001")
	got := qrDestination(base, id)
	want := "https://maps.example.test/?start=10000000-0000-4000-8000-000000000001"
	if got != want {
		t.Fatalf("destination = %q, want %q", got, want)
	}
}
