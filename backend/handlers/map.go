package handlers

import (
	"net/http"

	"interactive-map/db"
	"interactive-map/models"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

type mapFloor struct {
	Number    int    `json:"number"`
	Name      string `json:"name"`
	ImagePath string `json:"imagePath"`
}

type mapNode struct {
	ID              uuid.UUID `json:"id"`
	FloorID         int       `json:"floorId"`
	Name            string    `json:"name"`
	Type            string    `json:"type"`
	X               float64   `json:"x"`
	Y               float64   `json:"y"`
	Triage          string    `json:"triage,omitempty"`
	CareType        string    `json:"careType,omitempty"`
	PatientCategory string    `json:"patientCategory,omitempty"`
}

type mapSpecialist struct {
	NodeID     uuid.UUID `json:"nodeId"`
	LastName   string    `json:"lastName"`
	FirstName  string    `json:"firstName"`
	MiddleName string    `json:"middleName"`
	Specialty  string    `json:"specialty"`
}

func GetMap(c *gin.Context) {
	query := db.DB.WithContext(c.Request.Context())
	var floors []mapFloor
	var nodes []mapNode
	var specialists []mapSpecialist
	if err := query.Model(&models.Floor{}).Order("number asc").Find(&floors).Error; err != nil {
		writeDBError(c, err)
		return
	}
	if err := query.Model(&models.Node{}).Order("floor_id, name, id").Find(&nodes).Error; err != nil {
		writeDBError(c, err)
		return
	}
	if err := query.Model(&models.Specialist{}).Find(&specialists).Error; err != nil {
		writeDBError(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"floors": floors, "nodes": nodes, "specialists": specialists})
}
