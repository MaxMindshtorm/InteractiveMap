package handlers

import (
	"encoding/json"
	"errors"
	"io"
	"math"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgconn"
	"gorm.io/gorm"
)

func decodeStrict(c *gin.Context, target any) error {
	decoder := json.NewDecoder(io.LimitReader(c.Request.Body, 1<<20))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(target); err != nil {
		return err
	}
	var extra any
	if err := decoder.Decode(&extra); err != io.EOF {
		return errors.New("multiple JSON values")
	}
	return nil
}

func writeDBError(c *gin.Context, err error) {
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) {
		switch pgErr.Code {
		case "23505":
			c.JSON(http.StatusConflict, gin.H{"error": "Duplicate resource"})
			return
		case "23503", "23514", "23502":
			c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid resource data"})
			return
		case "P2001":
			c.JSON(http.StatusConflict, gin.H{"error": "Change conflicts with graph connections"})
			return
		}
	}
	c.JSON(http.StatusInternalServerError, gin.H{"error": "Database operation failed"})
}

func writeLookupError(c *gin.Context, err error, message string) {
	if errors.Is(err, gorm.ErrRecordNotFound) {
		c.JSON(http.StatusNotFound, gin.H{"error": message})
		return
	}
	writeDBError(c, err)
}

type nodeInput struct {
	FloorID         *int     `json:"floorId"`
	Name            string   `json:"name"`
	Type            string   `json:"type"`
	X               *float64 `json:"x"`
	Y               *float64 `json:"y"`
	Triage          string   `json:"triage"`
	CareType        string   `json:"careType"`
	PatientCategory string   `json:"patientCategory"`
}

func (n *nodeInput) validate() error {
	n.Name = strings.TrimSpace(n.Name)
	if n.FloorID == nil || *n.FloorID <= 0 || n.X == nil || n.Y == nil {
		return errors.New("floorId, x and y are required")
	}
	if n.Name == "" || len([]rune(n.Name)) > 100 {
		return errors.New("name must be 1–100 characters")
	}
	if !oneOf(n.Type, "cabinet", "reception", "exit", "turn", "stairs", "elevator") {
		return errors.New("invalid node type")
	}
	for _, value := range []float64{*n.X, *n.Y} {
		if math.IsNaN(value) || math.IsInf(value, 0) || value < 0 || value > 100 {
			return errors.New("coordinates must be between 0 and 100")
		}
	}
	if !oneOf(n.Triage, "", "red", "yellow", "green") || !oneOf(n.CareType, "", "red", "green", "blue", "purple", "pediatrics", "radiology", "functional_diagnostics") || !oneOf(n.PatientCategory, "", "adult", "child") {
		return errors.New("invalid node category")
	}
	return nil
}

func oneOf(value string, allowed ...string) bool {
	for _, candidate := range allowed {
		if value == candidate {
			return true
		}
	}
	return false
}

type edgeInput struct {
	NodeAID  string   `json:"nodeAId"`
	NodeBID  string   `json:"nodeBId"`
	Weight   *float64 `json:"weight"`
	Kind     string   `json:"kind"`
	IsActive *bool    `json:"isActive"`
}

func (e edgeInput) validateWeight() error {
	if e.Weight == nil || *e.Weight <= 0 || math.IsNaN(*e.Weight) || math.IsInf(*e.Weight, 0) {
		return errors.New("weight must be a finite positive number")
	}
	return nil
}

type specialistInput struct {
	NodeID     string `json:"nodeId"`
	LastName   string `json:"lastName"`
	FirstName  string `json:"firstName"`
	MiddleName string `json:"middleName"`
	Specialty  string `json:"specialty"`
}

func (s *specialistInput) validate() error {
	for _, field := range []*string{&s.LastName, &s.FirstName, &s.MiddleName, &s.Specialty} {
		*field = strings.TrimSpace(*field)
		if *field == "" || len([]rune(*field)) > 100 {
			return errors.New("specialist fields must be 1–100 characters")
		}
	}
	return nil
}
