package handlers

import (
	"net/http"

	"interactive-map/db"
	"interactive-map/models"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

func GetEdges(c *gin.Context) {
	var edges []models.Edge
	if err := db.DB.Find(&edges).Error; err != nil {
		writeDBError(c, err)
		return
	}
	c.JSON(http.StatusOK, edges)
}

func CreateEdge(c *gin.Context) {
	var input edgeInput
	if err := decodeStrict(c, &input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid JSON or unexpected field"})
		return
	}
	if err := input.validateWeight(); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	aID, errA := uuid.Parse(input.NodeAID)
	bID, errB := uuid.Parse(input.NodeBID)
	if errA != nil || errB != nil || aID == bID {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Two distinct valid node IDs are required"})
		return
	}
	var nodes []models.Node
	if err := db.DB.Where("id IN ?", []uuid.UUID{aID, bID}).Find(&nodes).Error; err != nil {
		writeDBError(c, err)
		return
	}
	if len(nodes) != 2 {
		c.JSON(http.StatusNotFound, gin.H{"error": "Edge endpoint not found"})
		return
	}
	byID := map[uuid.UUID]models.Node{nodes[0].ID: nodes[0], nodes[1].ID: nodes[1]}
	a, b := byID[aID], byID[bID]
	if a.FloorID == b.FloorID {
		if input.Kind == "" {
			input.Kind = "walk"
		}
		if input.Kind != "walk" {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Same-floor edge must be walk"})
			return
		}
	} else if input.Kind != "stairs" && input.Kind != "elevator" || a.Type != input.Kind || b.Type != input.Kind {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Cross-floor edge requires matching stairs or elevator portals and explicit kind"})
		return
	}
	var count int64
	if err := db.DB.Model(&models.Edge{}).Where("(node_a_id = ? AND node_b_id = ?) OR (node_a_id = ? AND node_b_id = ?)", aID, bID, bID, aID).Count(&count).Error; err != nil {
		writeDBError(c, err)
		return
	}
	if count > 0 {
		c.JSON(http.StatusConflict, gin.H{"error": "Edge already exists"})
		return
	}
	active := true
	if input.IsActive != nil {
		active = *input.IsActive
	}
	edge := models.Edge{NodeAID: aID, NodeBID: bID, Weight: *input.Weight, Kind: input.Kind, IsActive: active}
	if err := db.DB.Create(&edge).Error; err != nil {
		writeDBError(c, err)
		return
	}
	c.Set("resourceID", edge.ID.String())
	c.JSON(http.StatusCreated, edge)
}

func UpdateEdge(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid edge ID"})
		return
	}
	var input struct {
		Weight   *float64 `json:"weight"`
		IsActive *bool    `json:"isActive"`
	}
	if err := decodeStrict(c, &input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid JSON or unexpected field"})
		return
	}
	if err := (edgeInput{Weight: input.Weight}).validateWeight(); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	var edge models.Edge
	if err := db.DB.First(&edge, "id = ?", id).Error; err != nil {
		writeLookupError(c, err, "Edge not found")
		return
	}
	edge.Weight = *input.Weight
	if input.IsActive != nil {
		edge.IsActive = *input.IsActive
	}
	if err := db.DB.Save(&edge).Error; err != nil {
		writeDBError(c, err)
		return
	}
	c.JSON(http.StatusOK, edge)
}

func DeleteEdge(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid edge ID"})
		return
	}
	result := db.DB.Delete(&models.Edge{}, "id = ?", id)
	if result.Error != nil {
		writeDBError(c, result.Error)
		return
	}
	if result.RowsAffected == 0 {
		c.JSON(http.StatusNotFound, gin.H{"error": "Edge not found"})
		return
	}
	c.Status(http.StatusNoContent)
}
