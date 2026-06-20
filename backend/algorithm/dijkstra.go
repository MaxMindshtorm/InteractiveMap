package algorithm

import (
	"container/heap"
	"errors"
	"math"

	"interactive-map/models"

	"github.com/google/uuid"
)

// Define priority queue
type Item struct {
	nodeID   uuid.UUID
	distance float64
	index    int
}

type PriorityQueue []*Item

func (pq PriorityQueue) Len() int { return len(pq) }

func (pq PriorityQueue) Less(i, j int) bool {
	return pq[i].distance < pq[j].distance
}

func (pq PriorityQueue) Swap(i, j int) {
	pq[i], pq[j] = pq[j], pq[i]
	pq[i].index = i
	pq[j].index = j
}

func (pq *PriorityQueue) Push(x any) {
	n := len(*pq)
	item := x.(*Item)
	item.index = n
	*pq = append(*pq, item)
}

func (pq *PriorityQueue) Pop() any {
	old := *pq
	n := len(old)
	item := old[n-1]
	old[n-1] = nil  // avoid memory leak
	item.index = -1 // for safety
	*pq = old[0 : n-1]
	return item
}

// FindShortestPath calculates the shortest path from start to end.
// accessible filter removes "stairs" nodes.
func FindShortestPath(nodes []models.Node, edges []models.Edge, startID, endID uuid.UUID, accessible bool) ([]models.Node, error) {
	// Build adjacency list
	adj := make(map[uuid.UUID]map[uuid.UUID]float64)
	nodeMap := make(map[uuid.UUID]models.Node)

	for _, n := range nodes {
		// If accessible mode is on, ignore stairs
		if accessible && n.Type == "stairs" {
			continue
		}
		nodeMap[n.ID] = n
		adj[n.ID] = make(map[uuid.UUID]float64)
	}

	// Make sure start and end are in the filtered graph
	if _, ok := nodeMap[startID]; !ok {
		return nil, errors.New("start node not found or not accessible")
	}
	if _, ok := nodeMap[endID]; !ok {
		return nil, errors.New("end node not found or not accessible")
	}

	for _, e := range edges {
		nodeA, okA := nodeMap[e.NodeAID]
		nodeB, okB := nodeMap[e.NodeBID]

		if !okA || !okB {
			continue // one of the nodes is not in the graph (e.g. filtered out stairs)
		}

		weight := e.Weight
		// Add penalty for elevator to make it 'more expensive' than stairs as requested
		if nodeA.FloorID != nodeB.FloorID {
			if nodeA.Type == "elevator" && nodeB.Type == "elevator" {
				weight += 50.0 // Arbitrary penalty weight for elevators
			}
		}

		// Graph is undirected
		adj[e.NodeAID][e.NodeBID] = weight
		adj[e.NodeBID][e.NodeAID] = weight
	}

	// Dijkstra implementation
	dist := make(map[uuid.UUID]float64)
	prev := make(map[uuid.UUID]uuid.UUID)
	for id := range nodeMap {
		dist[id] = math.Inf(1)
	}
	dist[startID] = 0

	pq := make(PriorityQueue, 0)
	heap.Push(&pq, &Item{nodeID: startID, distance: 0})

	for pq.Len() > 0 {
		curr := heap.Pop(&pq).(*Item)
		u := curr.nodeID

		if u == endID {
			break // Found shortest path
		}

		if curr.distance > dist[u] {
			continue
		}

		for v, weight := range adj[u] {
			alt := dist[u] + weight
			if alt < dist[v] {
				dist[v] = alt
				prev[v] = u
				heap.Push(&pq, &Item{nodeID: v, distance: alt})
			}
		}
	}

	// Reconstruct path
	if math.IsInf(dist[endID], 1) {
		return nil, errors.New("no path found")
	}

	var path []models.Node
	curr := endID
	for {
		path = append([]models.Node{nodeMap[curr]}, path...)
		if curr == startID {
			break
		}
		curr = prev[curr]
	}

	return path, nil
}
