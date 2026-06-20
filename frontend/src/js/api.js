const API_BASE = '/api';

function getHeaders() {
    const headers = { 'Content-Type': 'application/json' };
    const token = localStorage.getItem('adminToken');
    if (token) {
        headers['Authorization'] = `Bearer ${token}`;
    }
    return headers;
}

const api = {
    async getFloors() {
        const res = await fetch(`${API_BASE}/floors`);
        return res.json();
    },
    async getNodes() {
        const res = await fetch(`${API_BASE}/nodes`);
        return res.json();
    },
    async getEdges() {
        const res = await fetch(`${API_BASE}/edges`);
        return res.json();
    },
    async createNode(nodeData) {
        const res = await fetch(`${API_BASE}/nodes`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(nodeData)
        });
        if (!res.ok) {
            if(res.status === 401) alert("Unauthorized: You must be logged in!");
            throw new Error('Failed to create node');
        }
        return res.json();
    },
    async updateNode(id, nodeData) {
        const res = await fetch(`${API_BASE}/nodes/${id}`, {
            method: 'PUT',
            headers: getHeaders(),
            body: JSON.stringify(nodeData)
        });
        if (!res.ok) throw new Error('Failed to update node');
        return res.json();
    },
    async deleteNode(id) {
        const res = await fetch(`${API_BASE}/nodes/${id}`, { 
            method: 'DELETE',
            headers: getHeaders()
        });
        if (!res.ok) throw new Error('Failed to delete node');
        return res.json();
    },
    async createEdge(edgeData) {
        const res = await fetch(`${API_BASE}/edges`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(edgeData)
        });
        if (!res.ok) throw new Error('Failed to create edge');
        return res.json();
    },
    async deleteEdge(id) {
        const res = await fetch(`${API_BASE}/edges/${id}`, { 
            method: 'DELETE',
            headers: getHeaders()
        });
        if (!res.ok) throw new Error('Failed to delete edge');
        return res.json();
    },
    async getRoute(startId, endId, accessible) {
        const res = await fetch(`${API_BASE}/route?start=${startId}&end=${endId}&accessible=${accessible}`);
        if (!res.ok) throw new Error('Route not found');
        return res.json();
    },
    async getSpecialists() {
        const res = await fetch(`${API_BASE}/specialists`);
        return res.json();
    },
    async createSpecialist(data) {
        const res = await fetch(`${API_BASE}/specialists`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(data)
        });
        if (!res.ok) throw new Error('Failed to create specialist');
        return res.json();
    },
    async updateSpecialist(id, data) {
        const res = await fetch(`${API_BASE}/specialists/${id}`, {
            method: 'PUT',
            headers: getHeaders(),
            body: JSON.stringify(data)
        });
        if (!res.ok) throw new Error('Failed to update specialist');
        return res.json();
    },
    async deleteSpecialist(id) {
        const res = await fetch(`${API_BASE}/specialists/${id}`, { 
            method: 'DELETE',
            headers: getHeaders()
        });
        if (!res.ok) throw new Error('Failed to delete specialist');
        return res.json();
    }
};
