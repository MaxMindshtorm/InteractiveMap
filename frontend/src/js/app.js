let nodes = [];
let edges = [];
let floors = [];
let currentFloor = 1;
let specialists = [];
let searchableCabinets = [];
let fuse;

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

const searchInput = document.getElementById('destination-input');
const autocompleteList = document.getElementById('autocomplete-list');
const toggleAccessible = document.getElementById('accessible-toggle');
const floorBtns = document.querySelectorAll('.floor-btn');
const routeInfo = document.getElementById('route-info');
const routeStepsList = document.getElementById('route-steps');

const destInfo = document.getElementById('destination-info');
const destCabinetName = document.getElementById('dest-cabinet-name');
const destDoctorName = document.getElementById('dest-doctor-name');
const destDoctorSpec = document.getElementById('dest-doctor-spec');

// Collapsible sidebar elements
const appContainer = document.getElementById('app-container');
const sidebarToggle = document.getElementById('sidebar-toggle');
const sidebarBackdrop = document.getElementById('sidebar-backdrop');
const sidebar = document.getElementById('app-sidebar');

let startNodeId = null;
let endNodeId = null;
let currentPath = [];
let animationOffset = 0;
let animationReq;

function setDestinationCookie(nodeId) {
    // Сохраняем куки на 4 часа (14400 секунд)
    document.cookie = `destinationNode=${nodeId}; max-age=14400; path=/`;
}

function getDestinationCookie() {
    const value = `; ${document.cookie}`;
    const parts = value.split(`; destinationNode=`);
    if (parts.length === 2) return parts.pop().split(';').shift();
    return null;
}

function clearDestinationCookie() {
    document.cookie = "destinationNode=; max-age=0; path=/";
}

function resizeCanvas() {
    // SVG automatically scales with wrapper, so resizeCanvas is just to ensure any layout updates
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
        
        // Подготовка данных для неточного поиска
        const cabinetNodes = nodes.filter(n => n.type === 'cabinet');
        searchableCabinets = cabinetNodes.map(node => {
            const spec = specialists.find(s => s.cabinet === node.name);
            return {
                node: node,
                searchString: spec 
                    ? `${node.name} ${spec.lastName} ${spec.firstName} ${spec.middleName} ${spec.specialty}`
                    : node.name,
                spec: spec
            };
        });

        if (typeof Fuse !== 'undefined') {
            fuse = new Fuse(searchableCabinets, {
                keys: ['searchString'],
                threshold: 0.4, // Порог для опечаток
                ignoreLocation: true
            });
        }
        
        // Parse URL params
        const urlParams = new URLSearchParams(window.location.search);
        const startParam = urlParams.get('start');
        
        if (startParam) {
            startNodeId = startParam;
            const startNode = nodes.find(n => n.id === startNodeId);
            if (startNode) {
                switchFloor(startNode.floorId);
            }
        } else if (nodes.length > 0) {
            // Default start node if not specified - look for first cabinet
            const firstCabinet = nodes.find(n => n.type === 'cabinet');
            if (firstCabinet) {
                startNodeId = firstCabinet.id;
                switchFloor(firstCabinet.floorId);
            } else {
                startNodeId = nodes[0].id;
                switchFloor(nodes[0].floorId);
            }
        }
        
        // Восстанавливаем пункт назначения из куки
        const savedDestinationId = getDestinationCookie();
        if (savedDestinationId) {
            const savedNode = nodes.find(n => n.id === savedDestinationId);
            if (savedNode) {
                endNodeId = savedNode.id;
                searchInput.value = savedNode.name;
                
                if (startNodeId && startNodeId !== endNodeId) {
                    // Автоматически строим маршрут к сохраненной точке
                    calculateRoute();
                } else if (startNodeId === endNodeId) {
                    // Пользователь дошел до пункта назначения, очищаем куки
                    clearDestinationCookie();
                    endNodeId = null;
                    searchInput.value = '';
                    destInfo.style.display = 'none';
                }
            }
        }
        
        resizeCanvas();
    } catch(e) {
        console.error("Init failed", e);
    }
}

// Floor switching
function switchFloor(floorNum) {
    currentFloor = floorNum;
    floorBtns.forEach(b => b.classList.remove('active'));
    const btn = document.querySelector(`.floor-btn[data-floor="${floorNum}"]`);
    if (btn) btn.classList.add('active');
    
    const floorData = floors.find(f => f.number === currentFloor);
    if (floorData) {
        img.src = floorData.imagePath;
    }
    draw();
    renderDomMarkers();
}

floorBtns.forEach(btn => btn.addEventListener('click', (e) => {
    switchFloor(parseInt(e.target.dataset.floor));
}));

// Autocomplete
searchInput.addEventListener('input', function() {
    const val = this.value;
    autocompleteList.innerHTML = '';
    if (!val || !fuse) return;

    const results = fuse.search(val);
    const matches = results.slice(0, 10).map(r => r.item);
    
    matches.forEach(m => {
        const node = m.node;
        const spec = m.spec;
        
        let displayHtml = `<strong>Кабинет ${escapeHTML(node.name)}</strong>`;
        let extraText = '';
        if (spec) {
            const lName = escapeHTML(spec.lastName);
            const fInitial = spec.firstName ? escapeHTML(spec.firstName).charAt(0) + '.' : '';
            const mInitial = spec.middleName ? escapeHTML(spec.middleName).charAt(0) + '.' : '';
            const specStr = escapeHTML(spec.specialty);
            extraText = `<br><small style="color:#666">${specStr} &bull; ${lName} ${fInitial}${mInitial}</small>`;
        }

        const div = document.createElement('div');
        div.innerHTML = `${displayHtml} <span style="float:right; color:#999; font-size:0.85em;">(Этаж ${node.floorId})</span>${extraText}`;
        div.addEventListener('click', () => {
            searchInput.value = node.name;
            endNodeId = node.id;
            autocompleteList.innerHTML = '';
            calculateRoute();
            
            // Automatically close sidebar on mobile to reveal map
            if (window.innerWidth <= 768 && appContainer) {
                appContainer.classList.add('sidebar-collapsed');
            }
        });
        autocompleteList.appendChild(div);
    });
});

toggleAccessible.addEventListener('change', () => {
    if (endNodeId) {
        calculateRoute();
    }
});

async function calculateRoute() {
    if (!startNodeId || !endNodeId) return;

    setDestinationCookie(endNodeId);

    try {
        const isAccessible = toggleAccessible.checked;
        currentPath = await api.getRoute(startNodeId, endNodeId, isAccessible);
        showDestinationInfo();
        renderRouteSteps();
        
        // Switch to start floor
        const startNode = nodes.find(n => n.id === startNodeId);
        if (startNode && currentFloor !== startNode.floorId) {
            switchFloor(startNode.floorId);
        } else {
            draw();
            renderDomMarkers();
        }
    } catch(e) {
        console.error(e);
        alert('Невозможно построить маршрут. Возможно, точки не связаны.');
    }
}

function renderRouteSteps() {
    routeInfo.style.display = 'block';
    routeStepsList.innerHTML = '';

    if (currentPath.length === 0) return;

    let steps = [];
    let curFl = currentPath[0].floorId;
    steps.push(`Начало: ${currentPath[0].name} (Этаж ${curFl})`);

    for(let i=1; i<currentPath.length; i++) {
        let prev = currentPath[i-1];
        let curr = currentPath[i];
        
        if (prev.floorId !== curr.floorId) {
            const byWhat = curr.type === 'elevator' || prev.type === 'elevator' ? 'на лифте' : 'по лестнице';
            const action = curr.floorId > prev.floorId ? 'Поднимитесь' : 'Спуститесь';
            steps.push(`${action} на ${curr.floorId} этаж ${byWhat}`);
        }
    }
    
    steps.push(`Конец: ${currentPath[currentPath.length-1].name} (Этаж ${currentPath[currentPath.length-1].floorId})`);

    steps.forEach(s => {
        const li = document.createElement('li');
        li.textContent = s;
        routeStepsList.appendChild(li);
    });
}

function showDestinationInfo() {
    if (!endNodeId) {
        destInfo.style.display = 'none';
        return;
    }
    const endNode = nodes.find(n => n.id === endNodeId);
    if (!endNode || endNode.type !== 'cabinet') {
        destInfo.style.display = 'none';
        return;
    }
    
    const spec = specialists.find(s => s.cabinet === endNode.name);
    destCabinetName.textContent = `Кабинет ${endNode.name}`;
    
    if (spec) {
        destDoctorName.textContent = `${spec.lastName} ${spec.firstName} ${spec.middleName}`;
        destDoctorSpec.textContent = spec.specialty;
    } else {
        destDoctorName.textContent = 'Нет данных о специалисте';
        destDoctorSpec.textContent = '';
    }
    
    destInfo.style.display = 'block';
}

function draw() {
    linesLayer.innerHTML = '';

    // Draw full graph lightly if no path? No, user only sees path and start point.
    
    if (currentPath.length > 0) {
        drawPath(currentPath);
    }
}

function getNodeColor(node, isSelected) {
    if (isSelected) return '#ff4757';

    if (node.careType === 'red') return '#ff4d4d';
    if (node.careType === 'green') return '#32cd32';
    if (node.careType === 'blue') return '#87cefa';
    if (node.careType === 'purple') return '#da70d6';

    if (node.triage === 'red') return '#ff4d4d';
    if (node.triage === 'yellow') return '#ffd700';
    if (node.triage === 'green') return '#32cd32';

    return node.type === 'cabinet' ? '#ff7f50' : '#333333';
}

function renderDomMarkers() {
    const layer = document.getElementById('markers-layer');
    if (!layer) return;
    layer.innerHTML = '';
    
    // Draw all visible nodes (except turns and the start/end nodes which are drawn separately)
    const endN = currentPath.length > 0 ? currentPath[currentPath.length - 1] : null;

    if (currentPath.length > 0) {
        for (let i = 0; i < currentPath.length - 1; i++) {
            const curr = currentPath[i];
            const next = currentPath[i + 1];
            if (curr.floorId === currentFloor && next.floorId !== currentFloor) {
                const action = next.floorId > curr.floorId ? 'Вверх на' : 'Вниз на';
                const byWhat = next.type === 'elevator' || curr.type === 'elevator' ? 'на лифте' : 'по лестнице';
                const text = `${action} ${next.floorId} этаж ${byWhat}`;
                
                const div = document.createElement('div');
                div.className = 'marker-pin';
                div.style.left = `${curr.x}%`;
                div.style.top = `${curr.y}%`;
                div.style.zIndex = 100;
                div.innerHTML = `
                    <div class="marker-text" style="color: #f39c12; background: #fff; padding: 2px 6px; border: 1px solid #f39c12; border-radius: 4px; white-space: nowrap;"></div>
                    <svg width="24" height="36" viewBox="0 0 24 36" style="filter: drop-shadow(0px 2px 2px rgba(0,0,0,0.3));" xmlns="http://www.w3.org/2000/svg">
                      <path d="M12 0C5.37 0 0 5.37 0 12c0 9 12 24 12 24s12-15 12-24c0-6.63-5.37-12-12-12z" fill="#f39c12"/>
                      <circle cx="12" cy="12" r="5" fill="#ffffff"/>
                    </svg>
                `;
                div.querySelector('.marker-text').textContent = text;
                layer.appendChild(div);
            }
        }
    }

    nodes.forEach(n => {
        if (n.floorId === currentFloor && n.type === 'cabinet') {
            if (n.id === startNodeId || (endN && n.id === endN.id)) return;

            const color = getNodeColor(n, false);
            const div = document.createElement('div');
            div.className = 'marker-pin';
            div.style.left = `${n.x}%`;
            div.style.top = `${n.y}%`;
            div.style.pointerEvents = 'auto'; // allow clicking
            
            div.innerHTML = `
                <div class="marker-text" style="font-size: 10px;"></div>
                <svg width="24" height="36" viewBox="0 0 24 36" style="filter: drop-shadow(0px 2px 2px rgba(0,0,0,0.3));" xmlns="http://www.w3.org/2000/svg">
                  <path d="M12 0C5.37 0 0 5.37 0 12c0 9 12 24 12 24s12-15 12-24c0-6.63-5.37-12-12-12z" fill="${color}"/>
                  <circle cx="12" cy="12" r="5" fill="#ffffff"/>
                </svg>
            `;
            div.querySelector('.marker-text').textContent = n.name;
            
            div.addEventListener('click', () => {
                searchInput.value = n.name;
                endNodeId = n.id;
                calculateRoute();
            });

            layer.appendChild(div);
        }
    });
    
    if (startNodeId) {
        const startN = nodes.find(n => n.id === startNodeId);
        if (startN && startN.floorId === currentFloor) {
            const div = document.createElement('div');
            div.className = 'marker-pin';
            div.style.left = `${startN.x}%`;
            div.style.top = `${startN.y}%`;
            div.innerHTML = `
                <div class="marker-text" style="color: #267359;"></div>
                <div style="position:absolute; bottom:0; left:12px; width:20px; height:10px; margin-left:-10px; margin-bottom:-5px; background:rgba(38, 115, 89, 0.5); border-radius:50%; animation: pulse 2s infinite;"></div>
                <svg width="24" height="36" viewBox="0 0 24 36" style="filter: drop-shadow(0px 2px 2px rgba(0,0,0,0.3));" xmlns="http://www.w3.org/2000/svg">
                  <path d="M12 0C5.37 0 0 5.37 0 12c0 9 12 24 12 24s12-15 12-24c0-6.63-5.37-12-12-12z" fill="#267359"/>
                  <circle cx="12" cy="12" r="5" fill="#ffffff"/>
                </svg>
            `;
            div.querySelector('.marker-text').textContent = startN.name;
            layer.appendChild(div);
        }
    }
    
    if (currentPath.length > 0) {
        const endN = currentPath[currentPath.length - 1];
        if (endN.floorId === currentFloor) {
            const div = document.createElement('div');
            div.className = 'marker-pin';
            div.style.left = `${endN.x}%`;
            div.style.top = `${endN.y}%`;
            div.innerHTML = `
                <div class="marker-text" style="color: #ff4757;"></div>
                <svg width="24" height="36" viewBox="0 0 24 36" style="filter: drop-shadow(0px 2px 2px rgba(0,0,0,0.3));" xmlns="http://www.w3.org/2000/svg">
                  <path d="M12 0C5.37 0 0 5.37 0 12c0 9 12 24 12 24s12-15 12-24c0-6.63-5.37-12-12-12z" fill="#ff4757"/>
                  <circle cx="12" cy="12" r="5" fill="#ffffff"/>
                </svg>
            `;
            div.querySelector('.marker-text').textContent = endN.name;
            layer.appendChild(div);
        }
    }
    
    const maxMarkerScale = window.innerWidth <= 768 ? 0.6 : 1;
    const markerScale = Math.min(maxMarkerScale, 1.5 / window.pzScale);
    document.querySelectorAll('.marker-pin').forEach(el => {
        el.style.transform = `scale(${markerScale})`;
    });
}

function drawPath(path) {
    if (path.length === 0) return;
    
    const maxMarkerScale = window.innerWidth <= 768 ? 0.6 : 1;
    const markerScale = Math.min(maxMarkerScale, 1.5 / window.pzScale);
    const strokeWidth = 4 * markerScale;

    for(let i=0; i<path.length - 1; i++) {
        const nA = path[i];
        const nB = path[i+1];
        
        if (nA.floorId === currentFloor && nB.floorId === currentFloor) {
            let color1 = '#90afa6';
            let color2 = null;
            if (nA.patientCategory === 'adult' && nB.patientCategory === 'adult') {
                color1 = '#4169e1';
            } else if (nA.patientCategory === 'child' && nB.patientCategory === 'child') {
                color1 = '#32cd32';
            } else if ((nA.patientCategory === 'adult' && nB.patientCategory === 'child') || (nA.patientCategory === 'child' && nB.patientCategory === 'adult')) {
                color1 = '#32cd32';
                color2 = '#4169e1';
            }

            const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
            line.setAttribute('x1', `${nA.x}%`);
            line.setAttribute('y1', `${nA.y}%`);
            line.setAttribute('x2', `${nB.x}%`);
            line.setAttribute('y2', `${nB.y}%`);
            line.setAttribute('stroke', color1);
            line.setAttribute('stroke-width', strokeWidth);
            line.setAttribute('stroke-linecap', 'round');
            line.setAttribute('class', 'route-line');
            linesLayer.appendChild(line);

            if (color2) {
                const lineDash = document.createElementNS('http://www.w3.org/2000/svg', 'line');
                lineDash.setAttribute('x1', `${nA.x}%`);
                lineDash.setAttribute('y1', `${nA.y}%`);
                lineDash.setAttribute('x2', `${nB.x}%`);
                lineDash.setAttribute('y2', `${nB.y}%`);
                lineDash.setAttribute('stroke', color2);
                lineDash.setAttribute('stroke-width', strokeWidth);
                lineDash.setAttribute('stroke-linecap', 'round');
                lineDash.setAttribute('stroke-dasharray', '10, 10');
                lineDash.setAttribute('class', 'route-line');
                linesLayer.appendChild(lineDash);
            }
        }
    }
}

// Collapsible Sidebar Setup
function setupSidebarToggle() {
    if (!sidebarToggle || !appContainer) return;

    // Initialize state: collapse sidebar on mobile devices on load
    if (window.innerWidth <= 768) {
        appContainer.classList.add('sidebar-collapsed');
    }

    // Toggle button handler
    sidebarToggle.addEventListener('click', () => {
        appContainer.classList.toggle('sidebar-collapsed');
    });

    // Backdrop overlay click handler (closes drawer on tap outside)
    if (sidebarBackdrop) {
        sidebarBackdrop.addEventListener('click', () => {
            appContainer.classList.add('sidebar-collapsed');
        });
    }

    // Redraw SVG route paths and reposition markers after transitions complete
    if (sidebar) {
        sidebar.addEventListener('transitionend', (e) => {
            if (e.propertyName === 'width' || e.propertyName === 'transform') {
                resizeCanvas();
            }
        });
    }
}

// Global update function called by panzoom.js when zooming
window.updateLinesScale = function() {
    const maxMarkerScale = window.innerWidth <= 768 ? 0.6 : 1;
    const markerScale = Math.min(maxMarkerScale, 1.5 / window.pzScale);
    document.querySelectorAll('.route-line').forEach(p => {
        p.setAttribute('stroke-width', 4 * markerScale);
    });
};

setupSidebarToggle();
init();
