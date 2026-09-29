package handlers

import (
	"fmt"
	"net/http"
	"net/url"

	"interactive-map/db"
	"interactive-map/models"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	qrcode "github.com/skip2/go-qrcode"
)

func GetNodes(c *gin.Context) {
	var nodes []models.Node
	if err := db.DB.Find(&nodes).Error; err != nil {
		writeDBError(c, err)
		return
	}
	c.JSON(http.StatusOK, nodes)
}

func validNodeInput(c *gin.Context) (nodeInput, bool) {
	var input nodeInput
	if err := decodeStrict(c, &input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid JSON or unexpected field"})
		return input, false
	}
	if err := input.validate(); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return input, false
	}
	var count int64
	if err := db.DB.Model(&models.Floor{}).Where("number = ?", *input.FloorID).Count(&count).Error; err != nil {
		writeDBError(c, err)
		return input, false
	}
	if count == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Floor does not exist"})
		return input, false
	}
	return input, true
}

func applyNodeInput(node *models.Node, input nodeInput) {
	node.FloorID = *input.FloorID
	node.Name = input.Name
	node.Type = input.Type
	node.X = *input.X
	node.Y = *input.Y
	node.Triage = input.Triage
	node.CareType = input.CareType
	node.PatientCategory = input.PatientCategory
}

func CreateNode(c *gin.Context) {
	input, ok := validNodeInput(c)
	if !ok {
		return
	}
	var node models.Node
	applyNodeInput(&node, input)
	if err := db.DB.Create(&node).Error; err != nil {
		writeDBError(c, err)
		return
	}
	c.Set("resourceID", node.ID.String())
	c.JSON(http.StatusCreated, node)
}

func UpdateNode(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid node ID"})
		return
	}
	input, ok := validNodeInput(c)
	if !ok {
		return
	}
	var node models.Node
	if err := db.DB.First(&node, "id = ?", id).Error; err != nil {
		writeLookupError(c, err, "Node not found")
		return
	}
	applyNodeInput(&node, input)
	if err := db.DB.Save(&node).Error; err != nil {
		writeDBError(c, err)
		return
	}
	c.JSON(http.StatusOK, node)
}

func DeleteNode(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid node ID"})
		return
	}
	result := db.DB.Delete(&models.Node{}, "id = ?", id)
	if result.Error != nil {
		writeDBError(c, result.Error)
		return
	}
	if result.RowsAffected == 0 {
		c.JSON(http.StatusNotFound, gin.H{"error": "Node not found"})
		return
	}
	c.Status(http.StatusNoContent)
}

func GenerateQR(base *url.URL) gin.HandlerFunc {
	return func(c *gin.Context) {
		id, err := uuid.Parse(c.Param("id"))
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid node ID"})
			return
		}
		var count int64
		if err := db.DB.Model(&models.Node{}).Where("id = ?", id).Count(&count).Error; err != nil {
			writeDBError(c, err)
			return
		}
		if count == 0 {
			c.JSON(http.StatusNotFound, gin.H{"error": "Node not found"})
			return
		}
		qr, err := qrcode.Encode(qrDestination(base, id), qrcode.Medium, 256)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "QR generation failed"})
			return
		}
		c.Header("Content-Disposition", fmt.Sprintf("attachment; filename=map-start-%s.png", id.String()))
		c.Data(http.StatusOK, "image/png", qr)
	}
}

func qrDestination(base *url.URL, id uuid.UUID) string {
	qrURL := *base
	qrURL.Path = "/"
	qrURL.RawQuery = url.Values{"start": {id.String()}}.Encode()
	return qrURL.String()
}
