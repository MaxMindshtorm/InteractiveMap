const mapContainerPz = document.getElementById('map-container');
const mapWrapperPz = document.getElementById('map-wrapper');

window.pzScale = 1;
let pzPanX = 0;
let pzPanY = 0;
let pzIsPanning = false;
let pzStartX = 0;
let pzStartY = 0;

mapContainerPz.addEventListener('wheel', (e) => {
    e.preventDefault();
    
    // Zoom amount
    const zoomFactor = e.deltaY > 0 ? 0.9 : 1.1;
    const newScale = Math.max(1, Math.min(window.pzScale * zoomFactor, 5));
    
    if (newScale !== window.pzScale) {
        // Calculate mouse position relative to wrapper
        const rect = mapWrapperPz.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;

        // Adjust pan to zoom towards mouse
        const ratio = 1 - (newScale / window.pzScale);
        pzPanX += mouseX * ratio;
        pzPanY += mouseY * ratio;
        window.pzScale = newScale;
        
        updateTransform();
    }
});

mapContainerPz.addEventListener('mousedown', (e) => {
    const isAdmin = document.getElementById('mode-select') !== null;
    
    // User app: Left click (0) and Right click (2) to pan. Admin app: Right click (2) to pan.
    if (!isAdmin && (e.button === 0 || e.button === 2)) {
        pzIsPanning = true;
    } else if (isAdmin && e.button === 2) {
        pzIsPanning = true;
    }

    if (pzIsPanning) {
        e.preventDefault();
        pzStartX = e.clientX - pzPanX;
        pzStartY = e.clientY - pzPanY;
        mapContainerPz.style.cursor = 'grabbing';
    }
});

window.addEventListener('mousemove', (e) => {
    if (!pzIsPanning) return;
    pzPanX = e.clientX - pzStartX;
    pzPanY = e.clientY - pzStartY;
    updateTransform();
});

window.addEventListener('mouseup', () => {
    pzIsPanning = false;
    mapContainerPz.style.cursor = '';
});

// Touch Events for Mobile (Pan and Pinch-to-Zoom)
let pzInitialDistance = null;
let pzInitialScale = 1;

mapContainerPz.addEventListener('touchstart', (e) => {
    const isAdmin = document.getElementById('mode-select') !== null;
    
    if (e.touches.length === 1) {
        // Allow pan on user side always, on admin side if needed (usually admin uses mouse but we'll allow touch pan)
        pzIsPanning = true;
        pzStartX = e.touches[0].clientX - pzPanX;
        pzStartY = e.touches[0].clientY - pzPanY;
    } else if (e.touches.length === 2) {
        pzIsPanning = false; // Disable single-finger pan when pinching
        pzInitialDistance = Math.hypot(
            e.touches[0].clientX - e.touches[1].clientX,
            e.touches[0].clientY - e.touches[1].clientY
        );
        pzInitialScale = window.pzScale;
    }
}, {passive: false});

window.addEventListener('touchmove', (e) => {
    if (pzIsPanning && e.touches.length === 1) {
        // Prevent scrolling while panning map
        if (e.target.closest('#map-container')) {
            e.preventDefault();
        }
        pzPanX = e.touches[0].clientX - pzStartX;
        pzPanY = e.touches[0].clientY - pzStartY;
        updateTransform();
    } else if (e.touches.length === 2 && pzInitialDistance) {
        if (e.target.closest('#map-container')) {
            e.preventDefault();
        }
        const currentDistance = Math.hypot(
            e.touches[0].clientX - e.touches[1].clientX,
            e.touches[0].clientY - e.touches[1].clientY
        );
        
        const zoomFactor = currentDistance / pzInitialDistance;
        const newScale = Math.max(1, Math.min(pzInitialScale * zoomFactor, 5));
        
        if (newScale !== window.pzScale) {
            const rect = mapWrapperPz.getBoundingClientRect();
            const mouseX = ((e.touches[0].clientX + e.touches[1].clientX) / 2) - rect.left;
            const mouseY = ((e.touches[0].clientY + e.touches[1].clientY) / 2) - rect.top;
            
            const ratio = 1 - (newScale / window.pzScale);
            pzPanX += mouseX * ratio;
            pzPanY += mouseY * ratio;
            window.pzScale = newScale;
            
            updateTransform();
        }
    }
}, {passive: false});

window.addEventListener('touchend', (e) => {
    pzIsPanning = false;
    pzInitialDistance = null;
    
    // If one finger remains after a pinch, reset the pan start coords so it doesn't jump
    if (e.touches.length === 1) {
        pzIsPanning = true;
        pzStartX = e.touches[0].clientX - pzPanX;
        pzStartY = e.touches[0].clientY - pzPanY;
    }
});

// Prevent context menu on right click
mapContainerPz.addEventListener('contextmenu', e => e.preventDefault());

function updateTransform() {
    mapWrapperPz.style.transform = `translate(${pzPanX}px, ${pzPanY}px) scale(${window.pzScale})`;
    
    const maxMarkerScale = window.innerWidth <= 768 ? 0.6 : 1;
    const markerScale = Math.min(maxMarkerScale, 1.5 / window.pzScale);
    document.querySelectorAll('.marker-pin, .marker-dot').forEach(el => {
        el.style.transform = `scale(${markerScale})`;
    });
    if (window.updateLinesScale) window.updateLinesScale();
}

// Reset pan/zoom on floor change
document.querySelectorAll('.floor-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        window.pzScale = 1;
        pzPanX = 0;
        pzPanY = 0;
        updateTransform();
    });
});
