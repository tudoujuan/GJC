// ==================== 公交模拟器 - 核心游戏逻辑 ====================

const GameState = {
    MENU: 'menu',
    PLAYING: 'playing',
    PAUSED: 'paused',
    GAME_OVER: 'gameover',
    LEVEL_COMPLETE: 'levelcomplete'
};

const CameraMode = {
    THIRD_PERSON: 0,
    FIRST_PERSON: 1,
    TOP_DOWN: 2,
    SIDE: 3
};

// ==================== 游戏配置 ====================
const CONFIG = {
    levels: [
        {
            id: 1,
            name: '城市街道',
            timeLimit: 300,
            maxPassengers: 8,
            fuel: 100,
            stations: 4,
            terrain: 'city'
        },
        {
            id: 2,
            name: '山路挑战',
            timeLimit: 360,
            maxPassengers: 8,
            fuel: 100,
            stations: 5,
            terrain: 'mountain'
        },
        {
            id: 3,
            name: '夜间驾驶',
            timeLimit: 300,
            maxPassengers: 8,
            fuel: 100,
            stations: 4,
            terrain: 'night'
        }
    ],
    physics: {
        acceleration: 15,
        braking: 25,
        maxSpeed: 60,
        turnSpeed: 2.5,
        friction: 0.98,
        gravity: 30,
        centerOfGravity: 0.3
    },
    camera: {
        thirdPersonDistance: 12,
        thirdPersonHeight: 5,
        firstPersonHeight: 2.2,
        firstPersonOffset: 0,
        mouseSensitivity: 0.002,
        cameraLerp: 0.1
    },
    gameplay: {
        stationRadius: 8,
        passengerSpawnChance: 0.8,
        fuelConsumption: 0.02,
        damageMultiplier: 1
    }
};

// ==================== 全局变量 ====================
let scene, camera, renderer;
let bus, wheels = [];
let stations = [];
let buildings = [];
let streetLights = [];
let passengers = [];
let trees = [];

let currentState = GameState.MENU;
let currentLevel = 0;
let cameraMode = CameraMode.THIRD_PERSON;

let gameData = {
    speed: 0,
    fuel: 100,
    time: 300,
    passengers: 0,
    maxPassengers: 8,
    totalPassengersDelivered: 0,
    distance: 0,
    damage: 0,
    score: 0,
    currentStationIndex: 0,
    isDoorOpen: false,
    atStation: false
};

let keys = {};
let mouse = { x: 0, y: 0, isLocked: false };
let cameraAngles = { theta: 0, phi: 0.5 };

let lastTime = 0;
let clock = new THREE.Clock();

// ==================== Three.js 初始化 ====================
function initThreeJS() {
    scene = new THREE.Scene();
    
    const canvas = document.getElementById('gameCanvas');
    renderer = new THREE.WebGLRenderer({ 
        canvas: canvas, 
        antialias: true,
        alpha: false 
    });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    
    camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 2000);
    
    setupLighting();
    setupEnvironment();
    
    window.addEventListener('resize', onWindowResize);
}

function setupLighting() {
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.4);
    scene.add(ambientLight);
    
    const directionalLight = new THREE.DirectionalLight(0xfff5e6, 1.0);
    directionalLight.position.set(100, 100, 50);
    directionalLight.castShadow = true;
    directionalLight.shadow.mapSize.width = 2048;
    directionalLight.shadow.mapSize.height = 2048;
    directionalLight.shadow.camera.near = 0.5;
    directionalLight.shadow.camera.far = 500;
    directionalLight.shadow.camera.left = -100;
    directionalLight.shadow.camera.right = 100;
    directionalLight.shadow.camera.top = 100;
    directionalLight.shadow.camera.bottom = -100;
    directionalLight.shadow.bias = -0.0001;
    scene.add(directionalLight);
    
    const hemisphereLight = new THREE.HemisphereLight(0x87CEEB, 0x8B7355, 0.3);
    scene.add(hemisphereLight);
}

function setupEnvironment() {
    const skyGeometry = new THREE.SphereGeometry(1000, 32, 32);
    const skyMaterial = new THREE.MeshBasicMaterial({
        color: 0x87CEEB,
        side: THREE.BackSide
    });
    const sky = new THREE.Mesh(skyGeometry, skyMaterial);
    scene.add(sky);
    
    const fog = new THREE.Fog(0x87CEEB, 200, 800);
    scene.fog = fog;
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

// ==================== 公交车模型 ====================
function createBus() {
    const busGroup = new THREE.Group();
    
    const bodyMaterial = new THREE.MeshStandardMaterial({ 
        color: 0x2E86AB,
        metalness: 0.3,
        roughness: 0.4
    });
    const windowMaterial = new THREE.MeshStandardMaterial({ 
        color: 0x87CEEB,
        metalness: 0.8,
        roughness: 0.1,
        transparent: true,
        opacity: 0.7
    });
    const wheelMaterial = new THREE.MeshStandardMaterial({ 
        color: 0x1a1a1a,
        metalness: 0.5,
        roughness: 0.7
    });
    const rimMaterial = new THREE.MeshStandardMaterial({ 
        color: 0x888888,
        metalness: 0.8,
        roughness: 0.2
    });
    
    const bodyGeometry = new THREE.BoxGeometry(4, 3, 10);
    const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
    body.position.y = 1.5;
    body.castShadow = true;
    body.receiveShadow = true;
    busGroup.add(body);
    
    const roofGeometry = new THREE.BoxGeometry(3.8, 0.3, 9.8);
    const roof = new THREE.Mesh(roofGeometry, bodyMaterial);
    roof.position.y = 3.15;
    roof.castShadow = true;
    busGroup.add(roof);
    
    const frontGeometry = new THREE.BoxGeometry(3.9, 2.5, 0.5);
    const frontMaterial = new THREE.MeshStandardMaterial({ 
        color: 0x2E86AB,
        metalness: 0.3,
        roughness: 0.4
    });
    const front = new THREE.Mesh(frontGeometry, frontMaterial);
    front.position.set(0, 1.25, -5.25);
    front.castShadow = true;
    busGroup.add(front);
    
    const windshieldGeometry = new THREE.BoxGeometry(3.5, 1.8, 0.1);
    const windshield = new THREE.Mesh(windshieldGeometry, windowMaterial);
    windshield.position.set(0, 1.7, -5.45);
    busGroup.add(windshield);
    
    const headlightGeometry = new THREE.BoxGeometry(0.6, 0.4, 0.1);
    const headlightMaterial = new THREE.MeshStandardMaterial({ 
        color: 0xffffaa,
        emissive: 0xffffaa,
        emissiveIntensity: 0.5
    });
    
    const headlight1 = new THREE.Mesh(headlightGeometry, headlightMaterial);
    headlight1.position.set(-1.2, 0.5, -5.5);
    busGroup.add(headlight1);
    
    const headlight2 = new THREE.Mesh(headlightGeometry, headlightMaterial);
    headlight2.position.set(1.2, 0.5, -5.5);
    busGroup.add(headlight2);
    
    const sideWindowGeometry = new THREE.BoxGeometry(0.1, 1.2, 1.5);
    for (let i = -3; i < 3; i++) {
        const leftWindow = new THREE.Mesh(sideWindowGeometry, windowMaterial);
        leftWindow.position.set(-2.0, 2, i * 1.6 + 0.5);
        busGroup.add(leftWindow);
        
        const rightWindow = new THREE.Mesh(sideWindowGeometry, windowMaterial);
        rightWindow.position.set(2.0, 2, i * 1.6 + 0.5);
        busGroup.add(rightWindow);
    }
    
    const doorGeometry = new THREE.BoxGeometry(0.15, 2.2, 1.2);
    const doorMaterial = new THREE.MeshStandardMaterial({ 
        color: 0x1a5276,
        metalness: 0.3,
        roughness: 0.5
    });
    
    const leftDoor = new THREE.Mesh(doorGeometry, doorMaterial);
    leftDoor.position.set(-2.0, 1.1, -2.5);
    leftDoor.castShadow = true;
    leftDoor.name = 'leftDoor';
    busGroup.add(leftDoor);
    
    const rightDoor = new THREE.Mesh(doorGeometry, doorMaterial);
    rightDoor.position.set(2.0, 1.1, -2.5);
    rightDoor.castShadow = true;
    rightDoor.name = 'rightDoor';
    busGroup.add(rightDoor);
    
    createWheels(busGroup);
    
    const taillightGeometry = new THREE.BoxGeometry(0.5, 0.3, 0.1);
    const taillightMaterial = new THREE.MeshStandardMaterial({ 
        color: 0xff0000,
        emissive: 0xff0000,
        emissiveIntensity: 0.3
    });
    
    const taillight1 = new THREE.Mesh(taillightGeometry, taillightMaterial);
    taillight1.position.set(-1.3, 0.8, 5.5);
    busGroup.add(taillight1);
    
    const taillight2 = new THREE.Mesh(taillightGeometry, taillightMaterial);
    taillight2.position.set(1.3, 0.8, 5.5);
    busGroup.add(taillight2);
    
    const brakeLightGeometry = new THREE.BoxGeometry(0.5, 0.2, 0.1);
    const brakeLightMaterial = new THREE.MeshStandardMaterial({ 
        color: 0xff0000,
        emissive: 0xff0000,
        emissiveIntensity: 0
    });
    
    const brakeLight1 = new THREE.Mesh(brakeLightGeometry, brakeLightMaterial);
    brakeLight1.position.set(-1.3, 1.2, 5.5);
    brakeLight1.name = 'brakeLight1';
    busGroup.add(brakeLight1);
    
    const brakeLight2 = new THREE.Mesh(brakeLightGeometry, brakeLightMaterial);
    brakeLight2.position.set(1.3, 1.2, 5.5);
    brakeLight2.name = 'brakeLight2';
    busGroup.add(brakeLight2);
    
    return busGroup;
}

function createWheels(busGroup) {
    const wheelGeometry = new THREE.CylinderGeometry(0.6, 0.6, 0.4, 16);
    const rimGeometry = new THREE.CylinderGeometry(0.4, 0.4, 0.42, 8);
    
    const wheelMaterial = new THREE.MeshStandardMaterial({ 
        color: 0x1a1a1a,
        metalness: 0.2,
        roughness: 0.8
    });
    const rimMaterial = new THREE.MeshStandardMaterial({ 
        color: 0x888888,
        metalness: 0.8,
        roughness: 0.2
    });
    
    const wheelPositions = [
        { x: -1.9, z: -3.5 },
        { x: 1.9, z: -3.5 },
        { x: -1.9, z: 3.5 },
        { x: 1.9, z: 3.5 }
    ];
    
    wheelPositions.forEach((pos, index) => {
        const wheelGroup = new THREE.Group();
        
        const wheel = new THREE.Mesh(wheelGeometry, wheelMaterial);
        wheel.rotation.z = Math.PI / 2;
        wheel.castShadow = true;
        wheelGroup.add(wheel);
        
        const rim = new THREE.Mesh(rimGeometry, rimMaterial);
        rim.rotation.z = Math.PI / 2;
        wheelGroup.add(rim);
        
        wheelGroup.position.set(pos.x, 0.6, pos.z);
        busGroup.add(wheelGroup);
        wheels.push(wheelGroup);
    });
}

// ==================== 城市场景 ====================
function createCityScene() {
    stations.forEach(s => scene.remove(s));
    buildings.forEach(b => scene.remove(b));
    streetLights.forEach(l => scene.remove(l));
    trees.forEach(t => scene.remove(t));
    passengers.forEach(p => scene.remove(p.mesh));
    
    stations = [];
    buildings = [];
    streetLights = [];
    trees = [];
    passengers = [];
    
    createRoad();
    createStations();
    createBuildings();
    createStreetLights();
    createTrees();
}

function createRoad() {
    const roadMaterial = new THREE.MeshStandardMaterial({ 
        color: 0x333333,
        roughness: 0.8
    });
    const sidewalkMaterial = new THREE.MeshStandardMaterial({ 
        color: 0x888888,
        roughness: 0.7
    });
    const lineMaterial = new THREE.MeshStandardMaterial({ 
        color: 0xffffff,
        roughness: 0.5
    });
    const grassMaterial = new THREE.MeshStandardMaterial({ 
        color: 0x4a7c4e,
        roughness: 0.9
    });
    
    const roadLength = 500;
    
    const roadGeometry = new THREE.PlaneGeometry(20, roadLength);
    const road = new THREE.Mesh(roadGeometry, roadMaterial);
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0, 0);
    road.receiveShadow = true;
    scene.add(road);
    
    for (let z = -roadLength/2 + 20; z < roadLength/2; z += 40) {
        const lineGeometry = new THREE.PlaneGeometry(0.3, 8);
        const line = new THREE.Mesh(lineGeometry, lineMaterial);
        line.rotation.x = -Math.PI / 2;
        line.position.set(0, 0.01, z);
        scene.add(line);
    }
    
    const sidewalkWidth = 4;
    const sidewalkGeometry = new THREE.PlaneGeometry(sidewalkWidth, roadLength);
    
    const leftSidewalk = new THREE.Mesh(sidewalkGeometry, sidewalkMaterial);
    leftSidewalk.rotation.x = -Math.PI / 2;
    leftSidewalk.position.set(-12, 0.05, 0);
    leftSidewalk.receiveShadow = true;
    scene.add(leftSidewalk);
    
    const rightSidewalk = new THREE.Mesh(sidewalkGeometry, sidewalkMaterial);
    rightSidewalk.rotation.x = -Math.PI / 2;
    rightSidewalk.position.set(12, 0.05, 0);
    rightSidewalk.receiveShadow = true;
    scene.add(rightSidewalk);
    
    const curbGeometry = new THREE.BoxGeometry(0.2, 0.15, roadLength);
    const curbMaterial = new THREE.MeshStandardMaterial({ 
        color: 0x666666,
        roughness: 0.7
    });
    
    const leftCurb = new THREE.Mesh(curbGeometry, curbMaterial);
    leftCurb.position.set(-10, 0.075, 0);
    scene.add(leftCurb);
    
    const rightCurb = new THREE.Mesh(curbGeometry, curbMaterial);
    rightCurb.position.set(10, 0.075, 0);
    scene.add(rightCurb);
    
    const grassWidth = 50;
    const grassGeometry = new THREE.PlaneGeometry(grassWidth, roadLength);
    
    const leftGrass = new THREE.Mesh(grassGeometry, grassMaterial);
    leftGrass.rotation.x = -Math.PI / 2;
    leftGrass.position.set(-40, -0.01, 0);
    leftGrass.receiveShadow = true;
    scene.add(leftGrass);
    
    const rightGrass = new THREE.Mesh(grassGeometry, grassMaterial);
    rightGrass.rotation.x = -Math.PI / 2;
    rightGrass.position.set(40, -0.01, 0);
    rightGrass.receiveShadow = true;
    scene.add(rightGrass);
}

function createStations() {
    const levelConfig = CONFIG.levels[currentLevel];
    const stationPositions = [];
    
    for (let i = 0; i < levelConfig.stations; i++) {
        const z = 180 - i * 90;
        stationPositions.push({ 
            x: -8, 
            z: z, 
            side: 'left',
            index: i
        });
    }
    
    stationPositions.forEach((pos, index) => {
        const stationGroup = createStation(pos.side);
        stationGroup.position.set(pos.x, 0, pos.z);
        scene.add(stationGroup);
        
        stations.push({
            mesh: stationGroup,
            position: new THREE.Vector3(pos.x, 0, pos.z),
            index: index,
            hasPassenger: Math.random() < CONFIG.gameplay.passengerSpawnChance,
            visited: false
        });
        
        if (index < stationPositions.length - 1 && stations.length > 0) {
            const nextZ = pos.z - 90;
            createRoadArrow(pos.x + 8, nextZ);
        }
    });
}

function createStation(side) {
    const stationGroup = new THREE.Group();
    
    const shelterMaterial = new THREE.MeshStandardMaterial({ 
        color: 0x2c3e50,
        metalness: 0.3,
        roughness: 0.5
    });
    const glassMaterial = new THREE.MeshStandardMaterial({ 
        color: 0x87CEEB,
        metalness: 0.8,
        roughness: 0.1,
        transparent: true,
        opacity: 0.5
    });
    const signMaterial = new THREE.MeshStandardMaterial({ 
        color: 0x1a5276,
        roughness: 0.6
    });
    
    const baseGeometry = new THREE.BoxGeometry(4, 0.2, 2);
    const base = new THREE.Mesh(baseGeometry, shelterMaterial);
    base.position.y = 0.1;
    base.receiveShadow = true;
    stationGroup.add(base);
    
    const poleGeometry = new THREE.CylinderGeometry(0.08, 0.08, 2.5, 8);
    const poleMaterial = new THREE.MeshStandardMaterial({ 
        color: 0x555555,
        metalness: 0.7,
        roughness: 0.3
    });
    
    const polePositions = [
        { x: -1.8, z: -0.8 },
        { x: 1.8, z: -0.8 },
        { x: -1.8, z: 0.8 },
        { x: 1.8, z: 0.8 }
    ];
    
    polePositions.forEach(pos => {
        const pole = new THREE.Mesh(poleGeometry, poleMaterial);
        pole.position.set(pos.x, 1.45, pos.z);
        pole.castShadow = true;
        stationGroup.add(pole);
    });
    
    const roofGeometry = new THREE.BoxGeometry(4.2, 0.1, 2.2);
    const roof = new THREE.Mesh(roofGeometry, shelterMaterial);
    roof.position.y = 2.75;
    roof.castShadow = true;
    stationGroup.add(roof);
    
    const backWallGeometry = new THREE.BoxGeometry(4, 2.5, 0.1);
    const backWall = new THREE.Mesh(backWallGeometry, glassMaterial);
    backWall.position.set(0, 1.45, -1);
    stationGroup.add(backWall);
    
    const signGeometry = new THREE.BoxGeometry(1, 0.8, 0.1);
    const sign = new THREE.Mesh(signGeometry, signMaterial);
    sign.position.set(1.5, 3, 0);
    sign.rotation.y = Math.PI / 2;
    stationGroup.add(sign);
    
    const lightGeometry = new THREE.BoxGeometry(0.8, 0.2, 0.2);
    const lightMaterial = new THREE.MeshStandardMaterial({ 
        color: 0xffffaa,
        emissive: 0xffffaa,
        emissiveIntensity: 0.3
    });
    const light = new THREE.Mesh(lightGeometry, lightMaterial);
    light.position.set(0, 2.6, 0);
    stationGroup.add(light);
    
    const roadMarkerGeometry = new THREE.PlaneGeometry(3, 0.5);
    const roadMarkerMaterial = new THREE.MeshStandardMaterial({ 
        color: 0xffcc00,
        roughness: 0.6
    });
    const roadMarker = new THREE.Mesh(roadMarkerGeometry, roadMarkerMaterial);
    roadMarker.rotation.x = -Math.PI / 2;
    roadMarker.position.set(side === 'left' ? 5 : -5, 0.02, 0);
    stationGroup.add(roadMarker);
    
    return stationGroup;
}

function createRoadArrow(x, z) {
    const arrowMaterial = new THREE.MeshStandardMaterial({ 
        color: 0xffffff,
        roughness: 0.6
    });
    
    const bodyGeometry = new THREE.PlaneGeometry(0.5, 4);
    const body = new THREE.Mesh(bodyGeometry, arrowMaterial);
    body.rotation.x = -Math.PI / 2;
    body.position.set(x, 0.02, z);
    scene.add(body);
    
    const headGeometry = new THREE.PlaneGeometry(2, 1.5);
    const head = new THREE.Mesh(headGeometry, arrowMaterial);
    head.rotation.x = -Math.PI / 2;
    head.position.set(x, 0.02, z - 2.75);
    scene.add(head);
}

function createBuildings() {
    const buildingColors = [
        0x8B4513, 0xA0522D, 0xCD853F, 0xD2B48C, 0xDEB887,
        0xBC8F8F, 0xF5DEB3, 0x8B7355, 0x696969, 0x708090
    ];
    
    for (let i = 0; i < 30; i++) {
        const buildingGroup = createBuilding(buildingColors);
        const side = Math.random() > 0.5 ? 1 : -1;
        const x = side * (20 + Math.random() * 30);
        const z = -180 + Math.random() * 360;
        
        buildingGroup.position.set(x, 0, z);
        buildingGroup.rotation.y = Math.random() * Math.PI * 2;
        
        const scale = 0.8 + Math.random() * 1.5;
        buildingGroup.scale.set(scale, scale, scale);
        
        scene.add(buildingGroup);
        buildings.push(buildingGroup);
    }
}

function createBuilding(colors) {
    const buildingGroup = new THREE.Group();
    
    const width = 6 + Math.random() * 8;
    const height = 8 + Math.random() * 20;
    const depth = 6 + Math.random() * 8;
    
    const color = colors[Math.floor(Math.random() * colors.length)];
    const buildingMaterial = new THREE.MeshStandardMaterial({ 
        color: color,
        roughness: 0.8
    });
    
    const geometry = new THREE.BoxGeometry(width, height, depth);
    const building = new THREE.Mesh(geometry, buildingMaterial);
    building.position.y = height / 2;
    building.castShadow = true;
    building.receiveShadow = true;
    buildingGroup.add(building);
    
    const windowMaterial = new THREE.MeshStandardMaterial({ 
        color: 0xffffaa,
        emissive: 0x333300,
        emissiveIntensity: 0.2,
        metalness: 0.5,
        roughness: 0.3
    });
    
    const windowWidth = 0.8;
    const windowHeight = 1.2;
    const windowDepth = 0.1;
    
    const rows = Math.floor(height / 2.5);
    const cols = Math.floor(width / 2);
    
    for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
            const windowGeom = new THREE.BoxGeometry(windowWidth, windowHeight, windowDepth);
            
            const frontWindow = new THREE.Mesh(windowGeom, windowMaterial);
            frontWindow.position.set(
                -width/2 + (col + 0.5) * (width / cols),
                row * 2.5 + 2,
                depth/2 + 0.05
            );
            buildingGroup.add(frontWindow);
            
            const backWindow = new THREE.Mesh(windowGeom, windowMaterial);
            backWindow.position.set(
                -width/2 + (col + 0.5) * (width / cols),
                row * 2.5 + 2,
                -depth/2 - 0.05
            );
            buildingGroup.add(backWindow);
        }
    }
    
    const roofMaterial = new THREE.MeshStandardMaterial({ 
        color: 0x4a4a4a,
        roughness: 0.7
    });
    const roofGeometry = new THREE.BoxGeometry(width + 0.2, 0.3, depth + 0.2);
    const roof = new THREE.Mesh(roofGeometry, roofMaterial);
    roof.position.y = height + 0.15;
    buildingGroup.add(roof);
    
    return buildingGroup;
}

function createStreetLights() {
    for (let z = -180; z < 200; z += 40) {
        const leftLight = createStreetLight();
        leftLight.position.set(-13, 0, z);
        scene.add(leftLight);
        streetLights.push(leftLight);
        
        const rightLight = createStreetLight();
        rightLight.position.set(13, 0, z);
        scene.add(rightLight);
        streetLights.push(rightLight);
    }
}

function createStreetLight() {
    const lightGroup = new THREE.Group();
    
    const poleGeometry = new THREE.CylinderGeometry(0.1, 0.15, 5, 8);
    const poleMaterial = new THREE.MeshStandardMaterial({ 
        color: 0x333333,
        metalness: 0.7,
        roughness: 0.3
    });
    const pole = new THREE.Mesh(poleGeometry, poleMaterial);
    pole.position.y = 2.5;
    pole.castShadow = true;
    lightGroup.add(pole);
    
    const armGeometry = new THREE.CylinderGeometry(0.05, 0.05, 2, 8);
    const arm = new THREE.Mesh(armGeometry, poleMaterial);
    arm.rotation.z = Math.PI / 2;
    arm.position.set(1, 5, 0);
    lightGroup.add(arm);
    
    const lampGeometry = new THREE.BoxGeometry(0.8, 0.3, 0.6);
    const lampMaterial = new THREE.MeshStandardMaterial({ 
        color: 0x222222,
        roughness: 0.5
    });
    const lamp = new THREE.Mesh(lampGeometry, lampMaterial);
    lamp.position.set(2, 5, 0);
    lightGroup.add(lamp);
    
    const bulbGeometry = new THREE.SphereGeometry(0.2, 16, 16);
    const bulbMaterial = new THREE.MeshStandardMaterial({ 
        color: 0xffffaa,
        emissive: 0xffffaa,
        emissiveIntensity: 0.5
    });
    const bulb = new THREE.Mesh(bulbGeometry, bulbMaterial);
    bulb.position.set(2, 4.8, 0);
    lightGroup.add(bulb);
    
    return lightGroup;
}

function createTrees() {
    for (let i = 0; i < 60; i++) {
        const tree = createTree();
        const side = Math.random() > 0.5 ? 1 : -1;
        const x = side * (25 + Math.random() * 40);
        const z = -180 + Math.random() * 360;
        
        tree.position.set(x, 0, z);
        const scale = 0.7 + Math.random() * 0.8;
        tree.scale.set(scale, scale, scale);
        
        scene.add(tree);
        trees.push(tree);
    }
}

function createTree() {
    const treeGroup = new THREE.Group();
    
    const trunkGeometry = new THREE.CylinderGeometry(0.2, 0.3, 2, 8);
    const trunkMaterial = new THREE.MeshStandardMaterial({ 
        color: 0x8B4513,
        roughness: 0.9
    });
    const trunk = new THREE.Mesh(trunkGeometry, trunkMaterial);
    trunk.position.y = 1;
    trunk.castShadow = true;
    treeGroup.add(trunk);
    
    const foliageMaterial = new THREE.MeshStandardMaterial({ 
        color: 0x228B22,
        roughness: 0.8
    });
    
    const foliage1Geometry = new THREE.ConeGeometry(1.5, 2, 8);
    const foliage1 = new THREE.Mesh(foliage1Geometry, foliageMaterial);
    foliage1.position.y = 2.5;
    foliage1.castShadow = true;
    treeGroup.add(foliage1);
    
    const foliage2Geometry = new THREE.ConeGeometry(1.2, 1.8, 8);
    const foliage2 = new THREE.Mesh(foliage2Geometry, foliageMaterial);
    foliage2.position.y = 3.5;
    foliage2.castShadow = true;
    treeGroup.add(foliage2);
    
    const foliage3Geometry = new THREE.ConeGeometry(0.8, 1.5, 8);
    const foliage3 = new THREE.Mesh(foliage3Geometry, foliageMaterial);
    foliage3.position.y = 4.3;
    foliage3.castShadow = true;
    treeGroup.add(foliage3);
    
    return treeGroup;
}

// ==================== 乘客系统 ====================
function createPassenger(position) {
    const passengerGroup = new THREE.Group();
    
    const bodyMaterial = new THREE.MeshStandardMaterial({ 
        color: new THREE.Color().setHSL(Math.random(), 0.7, 0.5),
        roughness: 0.7
    });
    const skinMaterial = new THREE.MeshStandardMaterial({ 
        color: 0xDEB887,
        roughness: 0.5
    });
    const hairMaterial = new THREE.MeshStandardMaterial({ 
        color: Math.random() > 0.5 ? 0x4a3728 : 0x2c1810,
        roughness: 0.8
    });
    
    const bodyGeometry = new THREE.CylinderGeometry(0.25, 0.25, 0.8, 12);
    const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
    body.position.y = 1.0;
    body.castShadow = true;
    passengerGroup.add(body);
    
    const upperSphereGeometry = new THREE.SphereGeometry(0.25, 12, 12);
    const upperSphere = new THREE.Mesh(upperSphereGeometry, bodyMaterial);
    upperSphere.position.y = 1.4;
    upperSphere.castShadow = true;
    passengerGroup.add(upperSphere);
    
    const lowerSphereGeometry = new THREE.SphereGeometry(0.25, 12, 12);
    const lowerSphere = new THREE.Mesh(lowerSphereGeometry, bodyMaterial);
    lowerSphere.position.y = 0.6;
    lowerSphere.castShadow = true;
    passengerGroup.add(lowerSphere);
    
    const headGeometry = new THREE.SphereGeometry(0.2, 16, 16);
    const head = new THREE.Mesh(headGeometry, skinMaterial);
    head.position.y = 1.8;
    head.castShadow = true;
    passengerGroup.add(head);
    
    const hairGeometry = new THREE.SphereGeometry(0.22, 16, 16, 0, Math.PI * 2, 0, Math.PI / 2);
    const hair = new THREE.Mesh(hairGeometry, hairMaterial);
    hair.position.y = 1.85;
    passengerGroup.add(hair);
    
    const legGeometry = new THREE.CylinderGeometry(0.08, 0.08, 0.5, 8);
    const legMaterial = new THREE.MeshStandardMaterial({ 
        color: 0x333333,
        roughness: 0.7
    });
    
    const leftLeg = new THREE.Mesh(legGeometry, legMaterial);
    leftLeg.position.set(-0.12, 0.25, 0);
    leftLeg.castShadow = true;
    passengerGroup.add(leftLeg);
    
    const rightLeg = new THREE.Mesh(legGeometry, legMaterial);
    rightLeg.position.set(0.12, 0.25, 0);
    rightLeg.castShadow = true;
    passengerGroup.add(rightLeg);
    
    return {
        mesh: passengerGroup,
        position: position.clone(),
        waiting: true,
        onBus: false,
        animation: { phase: Math.random() * Math.PI * 2 }
    };
}

function updatePassengers(deltaTime) {
    passengers.forEach(passenger => {
        if (passenger.waiting && !passenger.onBus) {
            passenger.animation.phase += deltaTime * 2;
            passenger.mesh.position.y = passenger.position.y + Math.sin(passenger.animation.phase) * 0.02;
            
            if (bus) {
                const direction = new THREE.Vector3();
                direction.subVectors(bus.position, passenger.mesh.position);
                direction.y = 0;
                direction.normalize();
                
                const lookAtPos = passenger.mesh.position.clone().add(direction);
                passenger.mesh.lookAt(lookAtPos);
            }
        }
    });
}

// ==================== 输入系统 ====================
function setupInput() {
    document.addEventListener('keydown', (e) => {
        keys[e.code] = true;
        
        if (e.code === 'KeyC' && currentState === GameState.PLAYING) {
            switchCamera();
        }
        
        if (e.code === 'KeyE' && currentState === GameState.PLAYING) {
            toggleDoor();
        }
        
        if (e.code === 'Escape') {
            if (currentState === GameState.PLAYING) {
                currentState = GameState.PAUSED;
            } else if (currentState === GameState.PAUSED) {
                currentState = GameState.PLAYING;
            }
        }
    });
    
    document.addEventListener('keyup', (e) => {
        keys[e.code] = false;
    });
    
    document.addEventListener('mousemove', (e) => {
        if (mouse.isLocked && currentState === GameState.PLAYING) {
            cameraAngles.theta -= e.movementX * CONFIG.camera.mouseSensitivity;
            cameraAngles.phi -= e.movementY * CONFIG.camera.mouseSensitivity;
            
            cameraAngles.phi = Math.max(-0.5, Math.min(1.2, cameraAngles.phi));
        }
    });
    
    const canvas = document.getElementById('gameCanvas');
    canvas.addEventListener('click', () => {
        if (currentState === GameState.PLAYING && !mouse.isLocked) {
            canvas.requestPointerLock();
        }
    });
    
    document.addEventListener('pointerlockchange', () => {
        mouse.isLocked = document.pointerLockElement === canvas;
    });
}

// ==================== 相机系统 ====================
function updateCamera(deltaTime) {
    if (!bus) return;
    
    const busPos = bus.position.clone();
    const busRot = bus.rotation.y;
    
    switch (cameraMode) {
        case CameraMode.THIRD_PERSON:
            updateThirdPersonCamera(busPos, busRot, deltaTime);
            break;
        case CameraMode.FIRST_PERSON:
            updateFirstPersonCamera(busPos, busRot);
            break;
        case CameraMode.TOP_DOWN:
            updateTopDownCamera(busPos);
            break;
        case CameraMode.SIDE:
            updateSideCamera(busPos, busRot);
            break;
    }
}

function updateThirdPersonCamera(busPos, busRot, deltaTime) {
    const distance = CONFIG.camera.thirdPersonDistance;
    const height = CONFIG.camera.thirdPersonHeight;
    
    const theta = cameraAngles.theta + busRot;
    
    const targetX = busPos.x + Math.sin(theta) * distance;
    const targetY = busPos.y + height;
    const targetZ = busPos.z + Math.cos(theta) * distance;
    
    camera.position.lerp(
        new THREE.Vector3(targetX, targetY, targetZ),
        CONFIG.camera.cameraLerp
    );
    
    const lookAtY = busPos.y + 2;
    camera.lookAt(busPos.x, lookAtY, busPos.z);
}

function updateFirstPersonCamera(busPos, busRot) {
    const height = CONFIG.camera.firstPersonHeight;
    const offset = CONFIG.camera.firstPersonOffset;
    
    const cameraOffset = new THREE.Vector3(offset, height, -4);
    cameraOffset.applyAxisAngle(new THREE.Vector3(0, 1, 0), busRot);
    
    camera.position.copy(busPos).add(cameraOffset);
    
    const lookAtOffset = new THREE.Vector3(0, height, -20);
    lookAtOffset.applyAxisAngle(new THREE.Vector3(0, 1, 0), busRot + cameraAngles.theta * 0.5);
    
    camera.lookAt(busPos.clone().add(lookAtOffset));
}

function updateTopDownCamera(busPos) {
    camera.position.set(busPos.x, 50, busPos.z + 20);
    camera.lookAt(busPos.x, 0, busPos.z);
}

function updateSideCamera(busPos, busRot) {
    const sideOffset = new THREE.Vector3(-15, 5, 0);
    sideOffset.applyAxisAngle(new THREE.Vector3(0, 1, 0), busRot);
    
    camera.position.copy(busPos).add(sideOffset);
    camera.lookAt(busPos.x, busPos.y + 2, busPos.z);
}

function switchCamera() {
    cameraMode = (cameraMode + 1) % 4;
    
    const cameraNames = ['第三人称', '第一人称', '俯视', '侧面'];
    const cameraInfo = document.getElementById('cameraInfo');
    cameraInfo.textContent = `视角: ${cameraNames[cameraMode]}`;
    cameraInfo.style.display = 'block';
    
    setTimeout(() => {
        cameraInfo.style.display = 'none';
    }, 2000);
}

// ==================== 车辆物理 ====================
function updateVehiclePhysics(deltaTime) {
    if (!bus || currentState !== GameState.PLAYING) return;
    
    const physics = CONFIG.physics;
    let acceleration = 0;
    let braking = 0;
    let steering = 0;
    
    if (keys['KeyW'] || keys['ArrowUp']) {
        acceleration = physics.acceleration;
    }
    if (keys['KeyS'] || keys['ArrowDown']) {
        if (gameData.speed > 0) {
            braking = physics.braking;
        } else {
            acceleration = -physics.acceleration * 0.5;
        }
    }
    
    if (keys['Space']) {
        braking = physics.braking * 1.5;
    }
    
    const speedFactor = Math.abs(gameData.speed) / physics.maxSpeed;
    const direction = gameData.speed > 0 ? 1 : -1;
    
    if (Math.abs(gameData.speed) > 0.5) {
        if (keys['KeyA'] || keys['ArrowLeft']) {
            steering = physics.turnSpeed * (1 - speedFactor * 0.7) * direction;
        }
        if (keys['KeyD'] || keys['ArrowRight']) {
            steering = -physics.turnSpeed * (1 - speedFactor * 0.7) * direction;
        }
    }
    
    if (gameData.speed > 0) {
        gameData.speed -= braking * deltaTime;
        gameData.speed = Math.max(0, gameData.speed);
    } else if (gameData.speed < 0) {
        gameData.speed += braking * deltaTime;
        gameData.speed = Math.min(0, gameData.speed);
    }
    
    gameData.speed += acceleration * deltaTime;
    
    gameData.speed *= physics.friction;
    
    gameData.speed = Math.max(-physics.maxSpeed * 0.3, Math.min(physics.maxSpeed, gameData.speed));
    
    if (steering !== 0) {
        const steerAmount = steering * deltaTime;
        bus.rotation.y += steerAmount * (Math.abs(gameData.speed) / physics.maxSpeed);
    }
    
    const forward = new THREE.Vector3(
        -Math.sin(bus.rotation.y),
        0,
        -Math.cos(bus.rotation.y)
    );
    
    const movement = forward.multiplyScalar(gameData.speed * deltaTime);
    bus.position.add(movement);
    
    gameData.distance += movement.length() * 0.001;
    
    updateWheelsRotation(deltaTime);
    updateBrakeLights(braking > 0);
    
    if (Math.abs(gameData.speed) > 1) {
        gameData.fuel -= CONFIG.gameplay.fuelConsumption * Math.abs(gameData.speed) * deltaTime;
        gameData.fuel = Math.max(0, gameData.fuel);
        
        if (gameData.fuel <= 0) {
            gameData.fuel = 0;
            gameData.speed = 0;
        }
    }
}

function updateWheelsRotation(deltaTime) {
    const rotationSpeed = gameData.speed * deltaTime * 2;
    
    wheels.forEach(wheel => {
        wheel.rotation.x += rotationSpeed;
    });
}

function updateBrakeLights(isBraking) {
    const intensity = isBraking ? 1 : 0;
    
    bus.traverse((child) => {
        if (child.name && child.name.startsWith('brakeLight')) {
            if (child.material) {
                child.material.emissiveIntensity = intensity;
            }
        }
    });
}

function toggleDoor() {
    gameData.isDoorOpen = !gameData.isDoorOpen;
    
    bus.traverse((child) => {
        if (child.name === 'leftDoor' || child.name === 'rightDoor') {
            const targetZ = gameData.isDoorOpen ? (child.name === 'leftDoor' ? -3.2 : -1.8) : -2.5;
            child.position.z = targetZ;
        }
    });
    
    if (gameData.isDoorOpen && gameData.atStation) {
        handlePassengerExchange();
    }
}

function handlePassengerExchange() {
    const currentStation = stations[gameData.currentStationIndex];
    if (!currentStation || currentStation.visited) return;
    
    if (gameData.passengers > 0) {
        const delivered = gameData.passengers;
        gameData.totalPassengersDelivered += delivered;
        gameData.passengers = 0;
        gameData.score += delivered * 100;
        
        showMessage(`${delivered} 名乘客已下车! +${delivered * 100}分`);
    }
    
    if (currentStation.hasPassenger && gameData.passengers < gameData.maxPassengers) {
        const waitingPassengers = Math.floor(Math.random() * 3) + 1;
        const toPickUp = Math.min(waitingPassengers, gameData.maxPassengers - gameData.passengers);
        
        gameData.passengers += toPickUp;
        currentStation.hasPassenger = false;
        currentStation.visited = true;
        gameData.score += toPickUp * 50;
        
        showMessage(`${toPickUp} 名乘客已上车! +${toPickUp * 50}分`);
        
        if (gameData.currentStationIndex < stations.length - 1) {
            gameData.currentStationIndex++;
        } else {
            checkLevelComplete();
        }
    }
    
    updatePassengerUI();
}

function showMessage(text) {
    const prompt = document.getElementById('stationPrompt');
    prompt.textContent = text;
    prompt.style.display = 'block';
    prompt.style.background = 'rgba(0, 150, 0, 0.9)';
    
    setTimeout(() => {
        prompt.style.display = 'none';
    }, 2000);
}

// ==================== 站点检测 ====================
function checkStationProximity() {
    if (!bus || currentState !== GameState.PLAYING) return;
    
    const currentStation = stations[gameData.currentStationIndex];
    if (!currentStation) return;
    
    const distance = bus.position.distanceTo(currentStation.position);
    const isNearStation = distance < CONFIG.gameplay.stationRadius;
    
    const prompt = document.getElementById('stationPrompt');
    
    if (isNearStation && Math.abs(gameData.speed) < 5) {
        gameData.atStation = true;
        prompt.textContent = '按 [E] 打开车门';
        prompt.style.display = 'block';
        prompt.style.background = 'rgba(0, 150, 0, 0.9)';
    } else if (isNearStation) {
        gameData.atStation = false;
        prompt.textContent = '请减速停车';
        prompt.style.display = 'block';
        prompt.style.background = 'rgba(200, 150, 0, 0.9)';
    } else {
        gameData.atStation = false;
        prompt.style.display = 'none';
    }
}

// ==================== 碰撞检测 ====================
function checkCollisions() {
    if (!bus || currentState !== GameState.PLAYING) return;
    
    const busHalfWidth = 2;
    const busHalfLength = 5;
    
    const roadLeft = -10;
    const roadRight = 10;
    const roadStart = -200;
    const roadEnd = 200;
    
    const busLeft = bus.position.x - busHalfWidth;
    const busRight = bus.position.x + busHalfWidth;
    const busFront = bus.position.z - busHalfLength;
    const busBack = bus.position.z + busHalfLength;
    
    let collided = false;
    let collisionNormal = new THREE.Vector3();
    
    if (busLeft < roadLeft) {
        const overlap = roadLeft - busLeft;
        bus.position.x += overlap;
        collisionNormal.x = 1;
        collided = true;
    }
    
    if (busRight > roadRight) {
        const overlap = busRight - roadRight;
        bus.position.x -= overlap;
        collisionNormal.x = -1;
        collided = true;
    }
    
    if (busFront < roadStart) {
        const overlap = roadStart - busFront;
        bus.position.z += overlap;
        collisionNormal.z = 1;
        collided = true;
    }
    
    if (busBack > roadEnd) {
        const overlap = busBack - roadEnd;
        bus.position.z -= overlap;
        collisionNormal.z = -1;
        collided = true;
    }
    
    if (collided) {
        const speedMag = Math.abs(gameData.speed);
        const damage = speedMag * 0.5 + 5;
        applyDamage(damage);
        
        const forward = new THREE.Vector3(
            -Math.sin(bus.rotation.y),
            0,
            -Math.cos(bus.rotation.y)
        );
        
        const dotProduct = forward.dot(collisionNormal);
        
        if (dotProduct > 0.5) {
            gameData.speed *= -0.3;
        } else if (dotProduct < -0.5) {
            gameData.speed *= 0.3;
        } else {
            gameData.speed *= 0.5;
        }
    }
    
    checkBuildingCollisions();
}

function checkBuildingCollisions() {
    if (!bus || currentState !== GameState.PLAYING) return;
    
    const busPos = bus.position;
    const busRadius = 5;
    
    for (const building of buildings) {
        const buildingPos = building.position;
        const distance = busPos.distanceTo(buildingPos);
        
        const buildingScale = building.scale.x;
        const buildingRadius = 8 * buildingScale;
        
        if (distance < busRadius + buildingRadius) {
            const overlap = (busRadius + buildingRadius) - distance;
            const direction = new THREE.Vector3();
            direction.subVectors(busPos, buildingPos).normalize();
            
            busPos.add(direction.multiplyScalar(overlap));
            
            const damage = Math.abs(gameData.speed) * 0.8 + 10;
            applyDamage(damage);
            gameData.speed *= -0.2;
            
            break;
        }
    }
    
    for (const station of stations) {
        const stationPos = station.position;
        const distance = busPos.distanceTo(stationPos);
        
        if (distance < busRadius + 3) {
            const overlap = (busRadius + 3) - distance;
            const direction = new THREE.Vector3();
            direction.subVectors(busPos, stationPos).normalize();
            
            busPos.add(direction.multiplyScalar(overlap));
            
            const damage = Math.abs(gameData.speed) * 0.5 + 5;
            applyDamage(damage);
            gameData.speed *= 0.4;
        }
    }
}

function applyDamage(amount) {
    gameData.damage += amount * CONFIG.gameplay.damageMultiplier;
    
    const overlay = document.getElementById('damageOverlay');
    overlay.style.opacity = Math.min(0.8, amount * 0.02);
    
    setTimeout(() => {
        overlay.style.opacity = 0;
    }, 200);
    
    if (gameData.damage > 100) {
        gameOver('车辆损坏严重');
    }
}

// ==================== UI 更新 ====================
function updateUI(deltaTime) {
    if (currentState === GameState.PLAYING) {
        gameData.time -= deltaTime;
        
        if (gameData.time <= 0) {
            gameData.time = 0;
            gameOver('时间耗尽');
        }
    }
    
    document.getElementById('speedValue').textContent = Math.abs(Math.round(gameData.speed * 3.6));
    
    const fuelPercent = Math.max(0, gameData.fuel);
    document.getElementById('fuelProgress').style.width = `${fuelPercent}%`;
    
    const fuelProgress = document.getElementById('fuelProgress');
    if (fuelPercent < 20) {
        fuelProgress.style.background = '#ff4444';
    } else if (fuelPercent < 40) {
        fuelProgress.style.background = '#ffaa00';
    } else {
        fuelProgress.style.background = 'linear-gradient(90deg, #ff6b6b, #ffd93d, #6bcf6b)';
    }
    
    const minutes = Math.floor(gameData.time / 60);
    const seconds = Math.floor(gameData.time % 60);
    document.getElementById('timeValue').textContent = 
        `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    
    const timeValue = document.getElementById('timeValue');
    if (gameData.time < 30) {
        timeValue.style.color = '#ff4444';
    } else if (gameData.time < 60) {
        timeValue.style.color = '#ffaa00';
    } else {
        timeValue.style.color = '#ffcc00';
    }
    
    updateMinimap();
}

function updatePassengerUI() {
    document.getElementById('passengerCount').textContent = gameData.passengers;
    document.getElementById('maxPassengers').textContent = gameData.maxPassengers;
}

function updateMinimap() {
    const canvas = document.getElementById('minimapCanvas');
    const ctx = canvas.getContext('2d');
    
    if (canvas.width !== 200 || canvas.height !== 200) {
        canvas.width = 200;
        canvas.height = 200;
    }
    
    ctx.fillStyle = '#1a1a2e';
    ctx.fillRect(0, 0, 200, 200);
    
    const scale = 0.4;
    const centerX = 100;
    const centerY = 100;
    
    ctx.fillStyle = '#333333';
    ctx.fillRect(centerX - 40, 0, 80, 200);
    
    ctx.strokeStyle = '#666666';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(centerX, 0);
    ctx.lineTo(centerX, 200);
    ctx.stroke();
    
    stations.forEach((station, index) => {
        const offsetX = (station.position.x - (bus ? bus.position.x : 0)) * scale;
        const offsetZ = (station.position.z - (bus ? bus.position.z : 0)) * scale;
        
        const screenX = centerX + offsetX;
        const screenY = centerY - offsetZ;
        
        if (screenX >= 0 && screenX <= 200 && screenY >= 0 && screenY <= 200) {
            ctx.fillStyle = index === gameData.currentStationIndex ? '#00ff88' : '#888888';
            ctx.beginPath();
            ctx.arc(screenX, screenY, 6, 0, Math.PI * 2);
            ctx.fill();
            
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 10px Arial';
            ctx.textAlign = 'center';
            ctx.fillText((index + 1).toString(), screenX, screenY + 4);
        }
    });
    
    if (bus) {
        const busX = centerX;
        const busY = centerY;
        
        ctx.save();
        ctx.translate(busX, busY);
        ctx.rotate(-bus.rotation.y);
        
        ctx.fillStyle = '#00d4ff';
        ctx.beginPath();
        ctx.moveTo(0, -12);
        ctx.lineTo(-6, 8);
        ctx.lineTo(6, 8);
        ctx.closePath();
        ctx.fill();
        
        ctx.restore();
    }
    
    ctx.fillStyle = '#ffffff';
    ctx.font = '10px Arial';
    ctx.textAlign = 'left';
    ctx.fillText('N', 185, 15);
    
    ctx.beginPath();
    ctx.moveTo(190, 25);
    ctx.lineTo(185, 35);
    ctx.lineTo(195, 35);
    ctx.closePath();
    ctx.fill();
}

// ==================== 游戏状态管理 ====================
function startGame(levelIndex) {
    currentLevel = levelIndex;
    const levelConfig = CONFIG.levels[levelIndex];
    
    gameData = {
        speed: 0,
        fuel: levelConfig.fuel,
        time: levelConfig.timeLimit,
        passengers: 0,
        maxPassengers: levelConfig.maxPassengers,
        totalPassengersDelivered: 0,
        distance: 0,
        damage: 0,
        score: 0,
        currentStationIndex: 0,
        isDoorOpen: false,
        atStation: false
    };
    
    if (bus) {
        scene.remove(bus);
    }
    bus = createBus();
    bus.position.set(0, 0, 180);
    bus.rotation.y = 0;
    scene.add(bus);
    
    createCityScene();
    
    stations.forEach((station, index) => {
        if (station.hasPassenger) {
            const passengerPos = station.position.clone();
            passengerPos.x += station.position.x < 0 ? 3 : -3;
            passengerPos.z += 2;
            
            const passenger = createPassenger(passengerPos);
            passenger.mesh.position.copy(passengerPos);
            scene.add(passenger.mesh);
            passengers.push(passenger);
        }
    });
    
    document.getElementById('levelTitle').textContent = `关卡 ${levelIndex + 1}`;
    document.querySelector('#levelInfo div:last-child').textContent = levelConfig.name;
    updatePassengerUI();
    document.getElementById('maxPassengers').textContent = levelConfig.maxPassengers;
    
    document.getElementById('startScreen').style.display = 'none';
    document.getElementById('gameOverScreen').style.display = 'none';
    document.getElementById('levelCompleteScreen').style.display = 'none';
    
    cameraAngles = { theta: 0, phi: 0.5 };
    cameraMode = CameraMode.THIRD_PERSON;
    
    currentState = GameState.PLAYING;
    clock.start();
    lastTime = performance.now();
}

function gameOver(reason) {
    currentState = GameState.GAME_OVER;
    
    document.getElementById('gameOverReason').textContent = reason;
    document.getElementById('finalPassengers').textContent = gameData.totalPassengersDelivered;
    document.getElementById('finalDistance').textContent = gameData.distance.toFixed(2);
    
    document.getElementById('gameOverScreen').style.display = 'flex';
    
    if (document.pointerLockElement) {
        document.exitPointerLock();
    }
}

function checkLevelComplete() {
    const allStationsVisited = stations.every(s => s.visited);
    
    if (allStationsVisited && gameData.passengers === 0) {
        levelComplete();
    }
}

function levelComplete() {
    currentState = GameState.LEVEL_COMPLETE;
    
    const timeBonus = Math.floor(gameData.time) * 2;
    const fuelBonus = Math.floor(gameData.fuel) * 5;
    const passengerBonus = gameData.totalPassengersDelivered * 100;
    
    gameData.score += timeBonus + fuelBonus;
    
    const minutes = Math.floor(gameData.time / 60);
    const seconds = Math.floor(gameData.time % 60);
    
    document.getElementById('remainingTime').textContent = 
        `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    document.getElementById('completePassengers').textContent = gameData.totalPassengersDelivered;
    document.getElementById('remainingFuel').textContent = Math.round(gameData.fuel);
    document.getElementById('finalScore').textContent = gameData.score;
    
    document.getElementById('levelCompleteScreen').style.display = 'flex';
    
    if (currentLevel < CONFIG.levels.length - 1) {
        document.querySelectorAll('.levelCard')[currentLevel + 1].classList.remove('locked');
    }
    
    if (document.pointerLockElement) {
        document.exitPointerLock();
    }
}

function returnToMenu() {
    currentState = GameState.MENU;
    
    document.getElementById('startScreen').style.display = 'flex';
    document.getElementById('gameOverScreen').style.display = 'none';
    document.getElementById('levelCompleteScreen').style.display = 'none';
    
    if (document.pointerLockElement) {
        document.exitPointerLock();
    }
}

// ==================== 主游戏循环 ====================
function gameLoop(currentTime) {
    requestAnimationFrame(gameLoop);
    
    const deltaTime = Math.min((currentTime - lastTime) / 1000, 0.1);
    lastTime = currentTime;
    
    if (currentState === GameState.PLAYING) {
        updateVehiclePhysics(deltaTime);
        updateCamera(deltaTime);
        checkStationProximity();
        checkCollisions();
        updatePassengers(deltaTime);
    }
    
    updateUI(deltaTime);
    
    renderer.render(scene, camera);
}

// ==================== 事件监听器 ====================
function setupEventListeners() {
    let selectedLevel = 0;
    
    document.querySelectorAll('.levelCard').forEach((card, index) => {
        card.addEventListener('click', () => {
            if (!card.classList.contains('locked')) {
                selectedLevel = index;
                document.querySelectorAll('.levelCard').forEach(c => {
                    c.style.borderColor = c === card ? '#00ff88' : '#00d4ff';
                });
            }
        });
    });
    
    document.getElementById('startBtn').addEventListener('click', () => {
        startGame(selectedLevel);
    });
    
    document.getElementById('restartBtn').addEventListener('click', () => {
        startGame(currentLevel);
    });
    
    document.getElementById('menuBtn').addEventListener('click', returnToMenu);
    
    document.getElementById('nextLevelBtn').addEventListener('click', () => {
        if (currentLevel < CONFIG.levels.length - 1) {
            startGame(currentLevel + 1);
        } else {
            returnToMenu();
        }
    });
    
    document.getElementById('replayBtn').addEventListener('click', () => {
        startGame(currentLevel);
    });
    
    document.getElementById('backMenuBtn').addEventListener('click', returnToMenu);
}

// ==================== 初始化 ====================
function init() {
    initThreeJS();
    setupInput();
    setupEventListeners();
    
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
    scene.add(ambientLight);
    
    const gridHelper = new THREE.GridHelper(100, 100, 0x444444, 0x222222);
    scene.add(gridHelper);
    
    lastTime = performance.now();
    gameLoop(lastTime);
    
    console.log('公交模拟器已加载 - 点击开始按钮进入游戏');
}

// 页面加载完成后初始化
window.addEventListener('load', init);
