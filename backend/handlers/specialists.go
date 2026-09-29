package handlers

import (
	"net/http"
	"strconv"

	"interactive-map/db"
	"interactive-map/models"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

func GetSpecialists(c *gin.Context) {
	var specialists []models.Specialist
	if err := db.DB.Find(&specialists).Error; err != nil {
		writeDBError(c, err)
		return
	}
	c.JSON(http.StatusOK, specialists)
}

func validSpecialistInput(c *gin.Context) (specialistInput, uuid.UUID, bool) {
	var input specialistInput
	if err := decodeStrict(c, &input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid JSON or unexpected field"})
		return input, uuid.Nil, false
	}
	if err := input.validate(); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return input, uuid.Nil, false
	}
	id, err := uuid.Parse(input.NodeID)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid node ID"})
		return input, uuid.Nil, false
	}
	var node models.Node
	if err := db.DB.First(&node, "id = ?", id).Error; err != nil {
		writeLookupError(c, err, "Cabinet node not found")
		return input, uuid.Nil, false
	}
	if node.Type != "cabinet" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Specialist node must be a cabinet"})
		return input, uuid.Nil, false
	}
	return input, id, true
}

func applySpecialistInput(s *models.Specialist, input specialistInput, id uuid.UUID) {
	s.NodeID = id
	s.LastName = input.LastName
	s.FirstName = input.FirstName
	s.MiddleName = input.MiddleName
	s.Specialty = input.Specialty
}

func CreateSpecialist(c *gin.Context) {
	input, id, ok := validSpecialistInput(c)
	if !ok {
		return
	}
	var specialist models.Specialist
	applySpecialistInput(&specialist, input, id)
	if err := db.DB.Create(&specialist).Error; err != nil {
		writeDBError(c, err)
		return
	}
	c.Set("resourceID", specialist.ID)
	c.JSON(http.StatusCreated, specialist)
}

func UpdateSpecialist(c *gin.Context) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil || id == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid specialist ID"})
		return
	}
	input, nodeID, ok := validSpecialistInput(c)
	if !ok {
		return
	}
	var specialist models.Specialist
	if err := db.DB.First(&specialist, "id = ?", id).Error; err != nil {
		writeLookupError(c, err, "Specialist not found")
		return
	}
	applySpecialistInput(&specialist, input, nodeID)
	if err := db.DB.Save(&specialist).Error; err != nil {
		writeDBError(c, err)
		return
	}
	c.JSON(http.StatusOK, specialist)
}

func DeleteSpecialist(c *gin.Context) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil || id == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid specialist ID"})
		return
	}
	result := db.DB.Delete(&models.Specialist{}, "id = ?", id)
	if result.Error != nil {
		writeDBError(c, result.Error)
		return
	}
	if result.RowsAffected == 0 {
		c.JSON(http.StatusNotFound, gin.H{"error": "Specialist not found"})
		return
	}
	c.Status(http.StatusNoContent)
}
