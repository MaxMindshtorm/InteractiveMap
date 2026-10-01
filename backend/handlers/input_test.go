package handlers

import (
	"math"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgconn"
	"gorm.io/gorm"
)

func TestNodeInputValidation(t *testing.T) {
	floor := 1
	x, y := 25.0, 75.0
	valid := nodeInput{FloorID: &floor, Name: "  Кабинет 101 ", Type: "cabinet", X: &x, Y: &y}
	if err := valid.validate(); err != nil {
		t.Fatal(err)
	}
	if valid.Name != "Кабинет 101" {
		t.Fatal("name was not trimmed")
	}
	for name, mutate := range map[string]func(*nodeInput){
		"empty name":    func(n *nodeInput) { n.Name = "  " },
		"invalid type":  func(n *nodeInput) { n.Type = "private" },
		"invalid floor": func(n *nodeInput) { n.FloorID = nil },
		"negative x":    func(n *nodeInput) { v := -1.0; n.X = &v },
		"nan y":         func(n *nodeInput) { v := math.NaN(); n.Y = &v },
		"invalid enum":  func(n *nodeInput) { n.Triage = "orange" },
	} {
		t.Run(name, func(t *testing.T) {
			n := valid
			mutate(&n)
			if err := n.validate(); err == nil {
				t.Fatal("invalid node accepted")
			}
		})
	}
}

func TestDatabaseErrorMapping(t *testing.T) {
	gin.SetMode(gin.TestMode)
	for _, test := range []struct {
		name string
		err  error
		want int
	}{
		{"missing", gorm.ErrRecordNotFound, http.StatusNotFound},
		{"portal conflict", &pgconn.PgError{Code: "P2001"}, http.StatusConflict},
		{"internal lookup", assertError("connection failed"), http.StatusInternalServerError},
	} {
		t.Run(test.name, func(t *testing.T) {
			recorder := httptest.NewRecorder()
			context, _ := gin.CreateTestContext(recorder)
			if test.name == "missing" || test.name == "internal lookup" {
				writeLookupError(context, test.err, "missing")
			} else {
				writeDBError(context, test.err)
			}
			if recorder.Code != test.want {
				t.Fatalf("status = %d, want %d", recorder.Code, test.want)
			}
		})
	}
}

type assertError string

func (e assertError) Error() string { return string(e) }

func TestEdgeWeightValidation(t *testing.T) {
	for _, value := range []float64{0, -1, math.NaN(), math.Inf(1)} {
		if err := (edgeInput{Weight: &value}).validateWeight(); err == nil {
			t.Fatal("invalid weight accepted")
		}
	}
	value := 1.5
	if err := (edgeInput{Weight: &value}).validateWeight(); err != nil {
		t.Fatal(err)
	}
}
