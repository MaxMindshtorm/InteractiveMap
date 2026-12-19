package algorithm

import (
	"context"
	"math"
	"testing"

	"github.com/google/uuid"
	"interactive-map/models"
)

func TestRoutes(t *testing.T) {
	ids := []uuid.UUID{uuid.New(), uuid.New(), uuid.New(), uuid.New(), uuid.New(), uuid.New()}
	nodes := []models.Node{
		{ID: ids[0], Type: "cabinet", FloorID: 1}, {ID: ids[1], Type: "stairs", FloorID: 1},
		{ID: ids[2], Type: "stairs", FloorID: 2}, {ID: ids[3], Type: "elevator", FloorID: 1},
		{ID: ids[4], Type: "elevator", FloorID: 2}, {ID: ids[5], Type: "cabinet", FloorID: 2},
	}
	edge := func(a, b int, weight float64, kind string) models.Edge {
		return models.Edge{NodeAID: ids[a], NodeBID: ids[b], Weight: weight, Kind: kind, IsActive: true}
	}
	edges := []models.Edge{edge(0, 1, 1, "walk"), edge(1, 2, 1, "stairs"), edge(2, 5, 1, "walk"), edge(0, 3, 2, "walk"), edge(3, 4, 2, "elevator"), edge(4, 5, 2, "walk")}
	check := func(start, end int, stairFree bool, cost float64, want []int) {
		t.Helper()
		path, total, err := FindShortestPath(context.Background(), nodes, edges, ids[start], ids[end], stairFree)
		if err != nil {
			t.Fatal(err)
		}
		if total != cost {
			t.Fatalf("route weight %v, want %v", total, cost)
		}
		if len(path) != len(want) {
			t.Fatalf("path length %d, want %d", len(path), len(want))
		}
		for i, n := range path {
			if n.ID != ids[want[i]] {
				t.Fatalf("step %d: %s", i, n.ID)
			}
		}
	}
	check(0, 0, false, 0, []int{0})
	check(0, 1, false, 1, []int{0, 1})
	check(0, 5, false, 3, []int{0, 1, 2, 5})
	check(0, 5, true, 6, []int{0, 3, 4, 5})
	for _, ends := range [][2]int{{1, 5}, {0, 2}} {
		if _, _, err := FindShortestPath(context.Background(), nodes, edges, ids[ends[0]], ids[ends[1]], true); err != ErrStairsEndpoint {
			t.Fatalf("stairs endpoint: %v", err)
		}
	}
	edges[4].IsActive = false
	if _, _, err := FindShortestPath(context.Background(), nodes, edges, ids[0], ids[5], true); err != ErrNoPath {
		t.Fatalf("closed elevator: %v", err)
	}
	edges[4].IsActive = true
	unknown := uuid.New()
	if _, _, err := FindShortestPath(context.Background(), nodes, edges, unknown, ids[5], false); err == nil {
		t.Fatal("unknown start accepted")
	}
	if _, _, err := FindShortestPath(context.Background(), nodes, edges, ids[0], unknown, false); err == nil {
		t.Fatal("unknown end accepted")
	}
	if _, _, err := FindShortestPath(context.Background(), nodes, nil, ids[0], ids[5], false); err == nil {
		t.Fatal("disconnected graph accepted")
	}
	for _, bad := range []float64{0, -1, math.NaN(), math.Inf(1)} {
		invalid := append([]models.Edge{}, edges...)
		invalid[0].Weight = bad
		if _, _, err := FindShortestPath(context.Background(), nodes, invalid, ids[0], ids[5], false); err == nil {
			t.Fatal("invalid weight accepted")
		}
	}
	for _, bad := range []models.Edge{edge(0, 0, 1, "walk"), edge(1, 0, 1, "walk")} {
		invalid := append(append([]models.Edge{}, edges...), bad)
		if _, _, err := FindShortestPath(context.Background(), nodes, invalid, ids[0], ids[5], false); err == nil {
			t.Fatal("invalid edge accepted")
		}
	}
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if _, _, err := FindShortestPath(ctx, nodes, edges, ids[0], ids[5], false); err != context.Canceled {
		t.Fatal("cancellation ignored")
	}
}

func TestEqualCostIsDeterministic(t *testing.T) {
	ids := []uuid.UUID{uuid.New(), uuid.New(), uuid.New(), uuid.New()}
	nodes := make([]models.Node, 4)
	for i := range nodes {
		nodes[i].ID = ids[i]
	}
	edges := []models.Edge{{NodeAID: ids[0], NodeBID: ids[1], Weight: 1, IsActive: true}, {NodeAID: ids[1], NodeBID: ids[3], Weight: 1, IsActive: true}, {NodeAID: ids[0], NodeBID: ids[2], Weight: 1, IsActive: true}, {NodeAID: ids[2], NodeBID: ids[3], Weight: 1, IsActive: true}}
	var first uuid.UUID
	for i := 0; i < 30; i++ {
		path, _, err := FindShortestPath(context.Background(), nodes, edges, ids[0], ids[3], false)
		if err != nil {
			t.Fatal(err)
		}
		if i == 0 {
			first = path[1].ID
		} else if path[1].ID != first {
			t.Fatal("equal-cost path changed")
		}
	}
}
