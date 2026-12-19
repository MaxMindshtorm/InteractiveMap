package algorithm

import (
	"container/heap"
	"context"
	"errors"
	"math"
	"sort"

	"interactive-map/models"

	"github.com/google/uuid"
)

var (
	ErrStairsEndpoint = errors.New("stairs excluded from route")
	ErrNoPath         = errors.New("no path found")
)

type item struct {
	id       uuid.UUID
	distance float64
}
type priorityQueue []item

func (q priorityQueue) Len() int { return len(q) }
func (q priorityQueue) Less(i, j int) bool {
	if q[i].distance == q[j].distance {
		return q[i].id.String() < q[j].id.String()
	}
	return q[i].distance < q[j].distance
}
func (q priorityQueue) Swap(i, j int) { q[i], q[j] = q[j], q[i] }
func (q *priorityQueue) Push(x any)   { *q = append(*q, x.(item)) }
func (q *priorityQueue) Pop() any {
	old := *q
	value := old[len(old)-1]
	*q = old[:len(old)-1]
	return value
}

type neighbor struct {
	id     uuid.UUID
	weight float64
}

func FindShortestPath(ctx context.Context, nodes []models.Node, edges []models.Edge, startID, endID uuid.UUID, stairFree bool) ([]models.Node, float64, error) {
	byID := make(map[uuid.UUID]models.Node, len(nodes))
	adj := make(map[uuid.UUID][]neighbor, len(nodes))
	for _, node := range nodes {
		byID[node.ID] = node
		adj[node.ID] = nil
	}
	if _, ok := byID[startID]; !ok {
		return nil, 0, errors.New("start node not found")
	}
	if _, ok := byID[endID]; !ok {
		return nil, 0, errors.New("end node not found")
	}
	if stairFree && (byID[startID].Type == "stairs" || byID[endID].Type == "stairs") {
		return nil, 0, ErrStairsEndpoint
	}
	seen := make(map[[2]uuid.UUID]bool, len(edges))
	for _, edge := range edges {
		if err := ctx.Err(); err != nil {
			return nil, 0, err
		}
		if edge.NodeAID == edge.NodeBID {
			return nil, 0, errors.New("self edge")
		}
		if edge.Weight <= 0 || math.IsNaN(edge.Weight) || math.IsInf(edge.Weight, 0) {
			return nil, 0, errors.New("invalid edge weight")
		}
		key := [2]uuid.UUID{edge.NodeAID, edge.NodeBID}
		if key[0].String() > key[1].String() {
			key[0], key[1] = key[1], key[0]
		}
		if seen[key] {
			return nil, 0, errors.New("duplicate edge")
		}
		seen[key] = true
		if !edge.IsActive {
			continue
		}
		a, okA := byID[edge.NodeAID]
		b, okB := byID[edge.NodeBID]
		if !okA || !okB {
			return nil, 0, errors.New("edge endpoint not found")
		}
		if stairFree && (edge.Kind == "stairs" || a.Type == "stairs" || b.Type == "stairs") {
			continue
		}
		adj[a.ID] = append(adj[a.ID], neighbor{b.ID, edge.Weight})
		adj[b.ID] = append(adj[b.ID], neighbor{a.ID, edge.Weight})
	}
	for id := range adj {
		sort.Slice(adj[id], func(i, j int) bool { return adj[id][i].id.String() < adj[id][j].id.String() })
	}
	dist := map[uuid.UUID]float64{startID: 0}
	prev := map[uuid.UUID]uuid.UUID{}
	queue := priorityQueue{{startID, 0}}
	heap.Init(&queue)
	for queue.Len() > 0 {
		if err := ctx.Err(); err != nil {
			return nil, 0, err
		}
		current := heap.Pop(&queue).(item)
		if current.distance != dist[current.id] {
			continue
		}
		if current.id == endID {
			break
		}
		for _, next := range adj[current.id] {
			candidate := current.distance + next.weight
			old, exists := dist[next.id]
			if !exists || candidate < old || (candidate == old && current.id.String() < prev[next.id].String()) {
				dist[next.id] = candidate
				prev[next.id] = current.id
				heap.Push(&queue, item{next.id, candidate})
			}
		}
	}
	if _, ok := dist[endID]; !ok {
		return nil, 0, ErrNoPath
	}
	ids := []uuid.UUID{endID}
	for ids[len(ids)-1] != startID {
		ids = append(ids, prev[ids[len(ids)-1]])
	}
	path := make([]models.Node, len(ids))
	for i, id := range ids {
		path[len(ids)-1-i] = byID[id]
	}
	return path, dist[endID], nil
}
