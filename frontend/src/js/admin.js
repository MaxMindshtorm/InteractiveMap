let nodes = [];
let edges = [];
let currentFloor = 1;
let floors = [];
let specialists = [];

function escapeHTML(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

const linesLayer = document.getElementById('lines-layer');
const img = document.getElementById('floor-image');

let selectedNode = null;
let linkingStartNode = null;
let dragNode = null;
let mode = 'select';
let mousePos = {x: 0, y: 0};

// UI Elements
const modeRadios = document.getElementsByName('mode');
const floorBtns = document.querySelectorAll('.floor-btn');
const addNodeModal = document.getElementById('add-node-modal');
const newNodeForm = document.getElementById('new-node-form');
const btnCancelNode = document.getElementById('btn-cancel-node');
const btnDelete = document.getElementById('btn-delete');
const nodeListEl = document.getElementById('admin-node-list');
const nodeProperties = document.getElementById('node-properties');
const nodeForm = document.getElementById('node-form');
const btnQr = document.getElementById('btn-qr');

const tabBtnGraph = document.getElementById('tab-btn-graph');
const tabBtnSpecs = document.getElementById('tab-btn-specs');
const tabGraph = document.getElementById('tab-graph');
const tabSpecs = document.getElementById('tab-specs');

const specForm = document.getElementById('specialist-form');
const specList = document.getElementById('specialist-list');
const specId = document.getElementById('spec-id');
const specCabinet = document.getElementById('spec-cabinet');
const specLast = document.getElementById('spec-last');
const specFirst = document.getElementById('spec-first');
const specMiddle = document.getElementById('spec-middle');
const specSpecialty = document.getElementById('spec-specialty');
const specCancelBtn = document.getElementById('spec-cancel-btn');

const newNodeName = document.getElementById('new-node-name');
const newNodeNameSelect = document.getElementById('new-node-name-select');
const newNodeType = document.getElementById('new-node-type');
const newNodeTriage = document.getElementById('new-node-triage');
const newNodeCaretype = document.getElementById('new-node-caretype');
const newNodePatientcategory = document.getElementById('new-node-patientcategory');

const nodeNameInput = document.getElementById('node-name');
const nodeNameSelect = document.getElementById('node-name-select');
const nodeTypeSelect = document.getElementById('node-type');
const nodeTriageSelect = document.getElementById('node-triage');
const nodeCaretypeSelect = document.getElementById('node-caretype');
const nodePatientcategorySelect = document.getElementById('node-patientcategory');

let tempNodePos = {x: 0, y: 0};

function resizeCanvas() {
    // SVG automatically scales
    draw();
}

window.addEventListener('resize', resizeCanvas);
img.addEventListener('load', resizeCanvas);

async function init() {
    try {
        floors = await api.getFloors();
        nodes = await api.getNodes() || [];
        edges = await api.getEdges() || [];
        specialists = await api.getSpecialists() || [];
        renderNodeList();
        renderSpecialistList();
        updateCabinetSelects();
        toggleInputSelect(newNodeType.value, newNodeName, newNodeNameSelect);
        toggleInputSelect(nodeTypeSelect.value, nodeNameInput, nodeNameSelect);
        resizeCanvas();
    } catch(e) {
        console.error("Init failed", e);
    }
}

// Modes
modeRadios.forEach(r => r.addEventListener('change', (e) => {
    mode = e.target.value;
    selectedNode = null;
    linkingStartNode = null;
    nodeProperties.style.display = 'none';
    draw();
}));

// Tabs
tabBtnGraph.addEventListener('click', () => {
    tabBtnGraph.classList.add('active');
    tabBtnSpecs.classList.remove('active');
    tabGraph.style.display = 'block';
    tabSpecs.style.display = 'none';
});
tabBtnSpecs.addEventListener('click', () => {
    tabBtnSpecs.classList.add('active');
    tabBtnGraph.classList.remove('active');
    tabSpecs.style.display = 'block';
    tabGraph.style.display = 'none';
});

// Floors
floorBtns.forEach(btn => btn.addEventListener('click', (e) => {
    currentFloor = parseInt(e.target.dataset.floor);
    floorBtns.forEach(b => b.classList.remove('active'));
    e.target.classList.add('active');
    
    // Change image
    const floorData = floors.find(f => f.number === currentFloor);
    if (floorData) {
        img.src = floorData.imagePath;
    } else {
        img.src = `/assets/stages/stage${currentFloor}.svg`;
    }
    selectedNode = null;
    nodeProperties.style.display = 'none';
    // Let img onload trigger resize and draw
}));

// Canvas Events
linesLayer.addEventListener('mousedown', (e) => {
    const rect = linesLayer.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const px = (x / rect.width) * 100;
    const py = (y / rect.height) * 100;

    const clickedNode = findNodeAt(px, py);

    if (mode === 'select') {
        if (clickedNode) {
            selectedNode = clickedNode;
            dragNode = clickedNode;
            showNodeProperties(clickedNode);
        } else {
            selectedNode = null;
            nodeProperties.style.display = 'none';
        }
    } else if (mode === 'add-node') {
        tempNodePos = {x: px, y: py};
        addNodeModal.style.display = 'flex';
    } else if (mode === 'add-edge') {
        if (clickedNode) {
            if (!linkingStartNode) {
                linkingStartNode = clickedNode;
            } else {
                if (linkingStartNode.id !== clickedNode.id) {
                    createEdge(linkingStartNode, clickedNode);
                }
                linkingStartNode = null;
            }
        }
    }
    draw();
});

linesLayer.addEventListener('mousemove', (e) => {
    const rect = linesLayer.getBoundingClientRect();
    mousePos.x = e.clientX - rect.left;
    mousePos.y = e.clientY - rect.top;

    if (dragNode && mode === 'select') {
        dragNode.x = (mousePos.x / rect.width) * 100;
        dragNode.y = (mousePos.y / rect.height) * 100;
        draw();
    } else if (mode === 'add-edge' && linkingStartNode) {
        draw();
    }
});

window.addEventListener('mouseup', async () => {
    if (dragNode) {
        // Save new position
        await api.updateNode(dragNode.id, dragNode);
        dragNode = null;
    }
});

// Forms
btnCancelNode.addEventListener('click', () => {
    addNodeModal.style.display = 'none';
    document.getElementById('new-node-name').value = '';
});

newNodeForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const type = newNodeType.value;
    let name = '';
    if (type === 'cabinet') {
        name = newNodeNameSelect.value;
    } else {
        name = newNodeName.value;
    }

    const newNode = await api.createNode({
        floorId: currentFloor,
        name,
        type,
        triage: newNodeTriage.value,
        careType: newNodeCaretype.value,
        patientCategory: newNodePatientcategory.value,
        x: tempNodePos.x,
        y: tempNodePos.y
    });

    nodes.push(newNode);
    addNodeModal.style.display = 'none';
    newNodeForm.reset();
    toggleInputSelect(newNodeType.value, newNodeName, newNodeNameSelect);
    renderNodeList();
    draw();
});

nodeForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!selectedNode) return;

    selectedNode.type = nodeTypeSelect.value;
    selectedNode.triage = nodeTriageSelect.value;
    selectedNode.careType = nodeCaretypeSelect.value;
    selectedNode.patientCategory = nodePatientcategorySelect.value;
    if (selectedNode.type === 'cabinet') {
        selectedNode.name = nodeNameSelect.value;
    } else {
        selectedNode.name = nodeNameInput.value;
    }

    await api.updateNode(selectedNode.id, selectedNode);
    renderNodeList();
    draw();
});

btnDelete.addEventListener('click', async () => {
    if (!selectedNode) return;
    if (confirm(`Удалить точку "${selectedNode.name}"?`)) {
        await api.deleteNode(selectedNode.id);
        nodes = nodes.filter(n => n.id !== selectedNode.id);
        edges = edges.filter(e => e.nodeAId !== selectedNode.id && e.nodeBId !== selectedNode.id);
        selectedNode = null;
        nodeProperties.style.display = 'none';
        renderNodeList();
        draw();
    }
});

btnQr.addEventListener('click', () => {
    if (!selectedNode) return;
    window.open(`/api/nodes/${selectedNode.id}/qr`, '_blank');
});

// Type change handlers
function toggleInputSelect(type, inputEl, selectEl) {
    if (type === 'cabinet') {
        inputEl.style.display = 'none';
        inputEl.required = false;
        selectEl.style.display = 'inline-block';
        selectEl.required = true;
    } else {
        inputEl.style.display = 'inline-block';
        inputEl.required = true;
        selectEl.style.display = 'none';
        selectEl.required = false;
    }
}

newNodeType.addEventListener('change', (e) => {
    toggleInputSelect(e.target.value, newNodeName, newNodeNameSelect);
});

nodeTypeSelect.addEventListener('change', (e) => {
    toggleInputSelect(e.target.value, nodeNameInput, nodeNameSelect);
});

// Specialists logic
specForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = {
        cabinet: specCabinet.value,
        lastName: specLast.value,
        firstName: specFirst.value,
        middleName: specMiddle.value,
        specialty: specSpecialty.value
    };
    
    if (specId.value) {
        await api.updateSpecialist(specId.value, data);
    } else {
        await api.createSpecialist(data);
    }
    
    specialists = await api.getSpecialists() || [];
    renderSpecialistList();
    updateCabinetSelects();
    resetSpecForm();
});

specCancelBtn.addEventListener('click', resetSpecForm);

function resetSpecForm() {
    specForm.reset();
    specId.value = '';
    specCancelBtn.style.display = 'none';
}

function renderSpecialistList() {
    specList.innerHTML = '';
    specialists.forEach(s => {
        const li = document.createElement('li');
        li.innerHTML = `<strong>${escapeHTML(s.cabinet)}</strong> - ${escapeHTML(s.lastName)} ${escapeHTML(s.firstName)} ${escapeHTML(s.middleName)} (${escapeHTML(s.specialty)})`;
        li.style.cursor = 'pointer';
        
        const btnDelete = document.createElement('button');
        btnDelete.textContent = '✖';
        btnDelete.className = 'btn btn-danger';
        btnDelete.style.padding = '2px 5px';
        btnDelete.style.marginLeft = '10px';
        btnDelete.onclick = async (e) => {
            e.stopPropagation();
            if (confirm(`Удалить специалиста из кабинета ${s.cabinet}?`)) {
                await api.deleteSpecialist(s.id);
                specialists = await api.getSpecialists() || [];
                renderSpecialistList();
                updateCabinetSelects();
            }
        };

        li.onclick = () => {
            specId.value = s.id;
            specCabinet.value = s.cabinet;
            specLast.value = s.lastName;
            specFirst.value = s.firstName;
            specMiddle.value = s.middleName;
            specSpecialty.value = s.specialty;
            specCancelBtn.style.display = 'inline-block';
        };
        
        li.appendChild(btnDelete);
        specList.appendChild(li);
    });
}

function updateCabinetSelects() {
    let opts = specialists.map(s => `<option value="${escapeHTML(s.cabinet)}">${escapeHTML(s.cabinet)}</option>`).join('');
    if (!opts) opts = `<option value="">Нет доступных кабинетов</option>`;
    newNodeNameSelect.innerHTML = opts;
    nodeNameSelect.innerHTML = opts;
}

// Helpers
function findNodeAt(px, py) {
    // Canvas threshold
    const thresholdX = (20 / linesLayer.getBoundingClientRect().width) * 100; 
    const thresholdY = (20 / linesLayer.getBoundingClientRect().height) * 100;

    for (let n of nodes) {
        if (n.floorId === currentFloor) {
            if (Math.abs(n.x - px) < thresholdX && Math.abs(n.y - py) < thresholdY) {
                return n;
            }
        }
    }
    return null;
}

function showNodeProperties(node) {
    nodeProperties.style.display = 'block';
    nodeTypeSelect.value = node.type;
    nodeTriageSelect.value = node.triage || '';
    nodeCaretypeSelect.value = node.careType || '';
    nodePatientcategorySelect.value = node.patientCategory || '';
    toggleInputSelect(node.type, nodeNameInput, nodeNameSelect);
    
    if (node.type === 'cabinet') {
        nodeNameSelect.value = node.name;
    } else {
        nodeNameInput.value = node.name;
    }
}

async function createEdge(nodeA, nodeB) {
    // Calculate eucledian distance for weight
    const dx = nodeA.x - nodeB.x;
    const dy = nodeA.y - nodeB.y;
    // Base weight on distance if same floor, else add a base value
    let weight = Math.sqrt(dx*dx + dy*dy);
    if (nodeA.floorId !== nodeB.floorId) {
        weight = 50.0; // Base cost for inter-floor
    }

    const newEdge = await api.createEdge({
        nodeAId: nodeA.id,
        nodeBId: nodeB.id,
        weight: weight
    });
    edges.push(newEdge);
}

function renderNodeList() {
    nodeListEl.innerHTML = '';
    nodes.filter(n => n.floorId === currentFloor).forEach(n => {
        const li = document.createElement('li');
        li.textContent = `${n.name} (${n.type})`;
        li.style.cursor = 'pointer';
        li.onclick = () => {
            selectedNode = n;
            showNodeProperties(n);
            draw();
        };
        nodeListEl.appendChild(li);
    });
}

function draw() {
    if (!linesLayer) return;
    linesLayer.innerHTML = '';

    // Draw Edges
    edges.forEach(e => {
        const nA = nodes.find(n => n.id === e.nodeAId);
        const nB = nodes.find(n => n.id === e.nodeBId);
        if (nA && nB && nA.floorId === currentFloor && nB.floorId === currentFloor) {
            drawEdge(nA, nB, '#ACC3BC');
        }
    });

    if (mode === 'add-edge' && linkingStartNode && linkingStartNode.floorId === currentFloor) {
        const markerScale = Math.min(1, 1.5 / window.pzScale);
        const strokeWidth = 2 * markerScale;
        
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('x1', `${linkingStartNode.x}%`);
        line.setAttribute('y1', `${linkingStartNode.y}%`);
        
        // Convert mouse pixels to percentage relative to linesLayer
        const rect = linesLayer.getBoundingClientRect();
        // The rect includes CSS transform scaling, so mousePos calculation in event listener is correct (px, py).
        line.setAttribute('x2', `${(mousePos.x / rect.width) * 100}%`);
        line.setAttribute('y2', `${(mousePos.y / rect.height) * 100}%`);
        
        line.setAttribute('stroke', '#90afa6');
        line.setAttribute('stroke-width', strokeWidth);
        line.setAttribute('stroke-dasharray', '5, 5');
        line.setAttribute('class', 'admin-edge');
        linesLayer.appendChild(line);
    }

    // Nodes are now drawn via DOM
    renderDomMarkers();
}

function getNodeColor(node, isSelected) {
    if (isSelected) return '#ff4757'; // Highlight selected node

    // Приоритет 1: CareType
    if (node.careType === 'red') return '#ff4d4d';
    if (node.careType === 'green') return '#32cd32';
    if (node.careType === 'blue') return '#87cefa';
    if (node.careType === 'purple') return '#da70d6';

    // Приоритет 2: Triage
    if (node.triage === 'red') return '#ff4d4d';
    if (node.triage === 'yellow') return '#ffd700';
    if (node.triage === 'green') return '#32cd32';

    // Default
    return node.type === 'cabinet' ? '#ff7f50' : '#333333';
}

function renderDomMarkers() {
    const layer = document.getElementById('markers-layer');
    layer.innerHTML = '';
    
    nodes.forEach(n => {
        if (n.floorId === currentFloor) {
            const isSelected = (n === selectedNode);
            const isCabinet = n.type === 'cabinet';
            
            const div = document.createElement('div');
            div.style.left = `${n.x}%`;
            div.style.top = `${n.y}%`;
            
            if (isCabinet) {
                const color = getNodeColor(n, isSelected);
                div.className = 'marker-pin';
                div.innerHTML = `
                    <div class="marker-text">${escapeHTML(n.name)}</div>
                    <svg width="24" height="36" viewBox="0 0 24 36" style="filter: drop-shadow(0px 2px 2px rgba(0,0,0,0.3));" xmlns="http://www.w3.org/2000/svg">
                      <path d="M12 0C5.37 0 0 5.37 0 12c0 9 12 24 12 24s12-15 12-24c0-6.63-5.37-12-12-12z" fill="${color}"/>
                      <circle cx="12" cy="12" r="5" fill="#ffffff"/>
                    </svg>
                `;
            } else {
                const color = getNodeColor(n, isSelected);
                div.className = 'marker-dot';
                div.innerHTML = `
                    <div class="marker-text" style="bottom: 12px;">${escapeHTML(n.name)}</div>
                    <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg">
                      <circle cx="8" cy="8" r="4" fill="${color}"/>
                      <circle cx="8" cy="8" r="6" fill="none" stroke="#ffffff" stroke-width="2"/>
                    </svg>
                `;
            }
            layer.appendChild(div);
        }
    });
    
    // Apply counter scale
    const markerScale = Math.min(1, 1.5 / window.pzScale);
    document.querySelectorAll('.marker-pin, .marker-dot').forEach(el => {
        el.style.transform = `scale(${markerScale})`;
    });
}

function drawEdge(nA, nB, defaultColor) {
    const linesLayer = document.getElementById('lines-layer');
    if (!linesLayer) return;
    
    const markerScale = Math.min(1, 1.5 / window.pzScale);
    const strokeWidth = 2 * markerScale;
    
    let color1 = defaultColor;
    let color2 = null;
    if (nA.patientCategory === 'adult' && nB.patientCategory === 'adult') {
        color1 = '#4169e1'; // Синий
    } else if (nA.patientCategory === 'child' && nB.patientCategory === 'child') {
        color1 = '#32cd32'; // Зеленый
    } else if ((nA.patientCategory === 'adult' && nB.patientCategory === 'child') || (nA.patientCategory === 'child' && nB.patientCategory === 'adult')) {
        color1 = '#32cd32'; // Базовый Зеленый
        color2 = '#4169e1'; // Поверх Синий пунктир
    }
    
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('x1', `${nA.x}%`);
    line.setAttribute('y1', `${nA.y}%`);
    line.setAttribute('x2', `${nB.x}%`);
    line.setAttribute('y2', `${nB.y}%`);
    line.setAttribute('stroke', color1);
    line.setAttribute('stroke-width', strokeWidth);
    line.setAttribute('class', 'admin-edge');
    
    linesLayer.appendChild(line);

    if (color2) {
        const lineDash = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        lineDash.setAttribute('x1', `${nA.x}%`);
        lineDash.setAttribute('y1', `${nA.y}%`);
        lineDash.setAttribute('x2', `${nB.x}%`);
        lineDash.setAttribute('y2', `${nB.y}%`);
        lineDash.setAttribute('stroke', color2);
        lineDash.setAttribute('stroke-width', strokeWidth);
        lineDash.setAttribute('stroke-dasharray', '10, 10');
        lineDash.setAttribute('class', 'admin-edge');
        linesLayer.appendChild(lineDash);
    }
}

window.updateLinesScale = function() {
    const markerScale = Math.min(1, 1.5 / window.pzScale);
    document.querySelectorAll('.admin-edge').forEach(p => {
        p.setAttribute('stroke-width', 2 * markerScale);
    });
};

function drawInterfloorEdge(node) {
    if (!linesLayer) return;
    const markerScale = Math.min(1, 1.5 / window.pzScale);
    const strokeWidth = 2 * markerScale;

    // Draw a line going UP indicating cross-floor connection
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('x1', `${node.x}%`);
    line.setAttribute('y1', `${node.y}%`);
    line.setAttribute('x2', `${node.x}%`);
    // subtract a small percentage for the visual cue
    line.setAttribute('y2', `calc(${node.y}% - 30px)`);
    line.setAttribute('stroke', '#ff9f43');
    line.setAttribute('stroke-width', strokeWidth);
    line.setAttribute('stroke-dasharray', '5, 5');
    line.setAttribute('class', 'admin-edge');
    
    linesLayer.appendChild(line);
}

init();
