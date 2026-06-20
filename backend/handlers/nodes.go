package handlers

import (
	"fmt"
	"log"
	"net/http"

	"interactive-map/db"
	"interactive-map/models"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	qrcode "github.com/skip2/go-qrcode"
)

func GetNodes(c *gin.Context) {
	log.Println("Fetching all nodes")
	var nodes []models.Node
	if err := db.DB.Find(&nodes).Error; err != nil {
		log.Printf("Error fetching nodes: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch nodes"})
		return
	}
	c.JSON(http.StatusOK, nodes)
}

func CreateNode(c *gin.Context) {
	var node models.Node
	if err := c.ShouldBindJSON(&node); err != nil {
		log.Printf("Error binding JSON for new node: %v", err)
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if err := db.DB.Create(&node).Error; err != nil {
		log.Printf("Error creating node: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to create node"})
		return
	}

	log.Printf("Created node with ID: %v", node.ID)
	c.JSON(http.StatusCreated, node)
}

func UpdateNode(c *gin.Context) {
	idStr := c.Param("id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		log.Printf("Invalid UUID for updating node: %v", idStr)
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid UUID"})
		return
	}

	var node models.Node
	if err := db.DB.First(&node, "id = ?", id).Error; err != nil {
		log.Printf("Node not found for update: %v", id)
		c.JSON(http.StatusNotFound, gin.H{"error": "Node not found"})
		return
	}

	if err := c.ShouldBindJSON(&node); err != nil {
		log.Printf("Error binding JSON for updating node %v: %v", id, err)
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// Make sure ID doesn't get overridden by JSON
	node.ID = id
	if err := db.DB.Save(&node).Error; err != nil {
		log.Printf("Error saving updated node %v: %v", id, err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to update node"})
		return
	}

	log.Printf("Updated node with ID: %v", node.ID)
	c.JSON(http.StatusOK, node)
}

func DeleteNode(c *gin.Context) {
	idStr := c.Param("id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		log.Printf("Invalid UUID for deleting node: %v", idStr)
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid UUID"})
		return
	}

	if err := db.DB.Delete(&models.Node{}, "id = ?", id).Error; err != nil {
		log.Printf("Error deleting node %v: %v", id, err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to delete node"})
		return
	}

	log.Printf("Deleted node with ID: %v", id)
	c.JSON(http.StatusOK, gin.H{"message": "Node deleted"})
}

func GenerateQR(c *gin.Context) {
	idStr := c.Param("id")
	if _, err := uuid.Parse(idStr); err != nil {
		log.Printf("Invalid UUID for QR generation: %v", idStr)
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid UUID"})
		return
	}

	log.Printf("Generating QR code for node: %v", idStr)

	// Assuming the app runs on localhost or a configured domain.
	domain := c.Request.Host
	url := fmt.Sprintf("http://%s/?start=%s", domain, idStr)

	qr, err := qrcode.Encode(url, qrcode.Medium, 256)
	if err != nil {
		log.Printf("Error encoding QR for %v: %v", idStr, err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to generate QR code"})
		return
	}

	c.Data(http.StatusOK, "image/png", qr)
}
