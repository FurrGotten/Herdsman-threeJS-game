import * as THREE from 'three';

const WIDTH = 900;
const HEIGHT = 600;

class Hero {
    mesh: THREE.Mesh;
    speed = 300;
    target: THREE.Vector2 | null = null;
    velocity = new THREE.Vector2(0, 0);

    constructor(public scene: THREE.Scene) {
        const g = new THREE.CircleGeometry(20, 24);
        const m = new THREE.MeshBasicMaterial({color: 0xff3333});
        this.mesh = new THREE.Mesh(g, m);
        this.mesh.position.set(0, 0, 1);
        scene.add(this.mesh);
    }

    setPosition(v: THREE.Vector2) {
        this.mesh.position.set(v.x, v.y, 1);
    }

    update(dt: number) {
        if (this.target) {
            const pos = new THREE.Vector2(this.mesh.position.x, this.mesh.position.y);
            const desired = new THREE.Vector2().subVectors(this.target, pos);
            const dist = desired.length();
            if (dist < 4) {
                this.velocity.set(0, 0);
                this.target = null;
            } else {
                desired.normalize().multiplyScalar(this.speed);
                this.velocity.lerp(desired, 0.25);
                this.mesh.position.x += this.velocity.x * dt;
                this.mesh.position.y += this.velocity.y * dt;
            }
        } else {
            this.velocity.multiplyScalar(0.8);
            this.mesh.position.x += this.velocity.x * dt;
            this.mesh.position.y += this.velocity.y * dt;
        }
        this.mesh.position.x = Math.max(-WIDTH / 2 + 40, Math.min(WIDTH / 2 - 40, this.mesh.position.x));
        this.mesh.position.y = Math.max(-HEIGHT / 2 + 40, Math.min(HEIGHT / 2 - 40, this.mesh.position.y));
    }
}

class Animal {
    mesh: THREE.Mesh;
    following = false;
    patrolTarget: THREE.Vector2 | null = null;
    patrolSpeed = 50; // px/sec
    patrolRange = 400;

    constructor(public scene: THREE.Scene, public id: number, public pos: THREE.Vector2) {
        const g = new THREE.CircleGeometry(12, 18);
        const m = new THREE.MeshBasicMaterial({color: 0xffffff});
        this.mesh = new THREE.Mesh(g, m);
        this.mesh.position.set(pos.x, pos.y, 0.5);
        scene.add(this.mesh);
        this.pickNewPatrolTarget();
    }

    setPosition(v: THREE.Vector2) {
        this.mesh.position.set(v.x, v.y, 0.5);
    }

    pickNewPatrolTarget(bounds?: { left: number; right: number; top: number; bottom: number }) {
        if (!bounds) {
            const offsetX = (Math.random() - 0.5) * this.patrolRange;
            const offsetY = (Math.random() - 0.5) * this.patrolRange;
            this.patrolTarget = new THREE.Vector2(this.mesh.position.x + offsetX, this.mesh.position.y + offsetY);
            return;
        }

        // pick a random target inside bounds
        const x = Math.random() * (bounds.right - bounds.left) + bounds.left;
        const y = Math.random() * (bounds.top - bounds.bottom) + bounds.bottom;
        this.patrolTarget = new THREE.Vector2(x, y);
    }

    patrol(dt: number) {
        if (this.following || !this.patrolTarget) return;
        const pos = new THREE.Vector2(this.mesh.position.x, this.mesh.position.y);
        const dir = new THREE.Vector2().subVectors(this.patrolTarget, pos);
        const dist = dir.length();
        if (dist < 10) {
            this.pickNewPatrolTarget();
            return;
        }
        dir.normalize().multiplyScalar(this.patrolSpeed * dt);
        this.mesh.position.x += dir.x;
        this.mesh.position.y += dir.y;
    }
}

class Game {
    scene: THREE.Scene;
    camera: THREE.OrthographicCamera;
    renderer: THREE.WebGLRenderer;
    safeBoundDistance = 20;
    worldBounds = {
        left: -WIDTH / 2 + this.safeBoundDistance,
        right: WIDTH / 2 - this.safeBoundDistance,
        top: HEIGHT / 2 - this.safeBoundDistance,
        bottom: -HEIGHT / 2 + this.safeBoundDistance,
    };
    hero: Hero;
    animals: Animal[] = [];
    group: Animal[] = [];
    maxGroup = 5;
    yardCenter = new THREE.Vector2(250 - WIDTH / 2, -150 + HEIGHT / 2); // relative to center; will update
    yardHeight = 100;
    yardWidth = 200;
    score = 0;
    scoreEl = document.getElementById('score')!;
    keys = {w: false, a: false, s: false, d: false};
    pointerDown = false;
    pointerPos = new THREE.Vector2();
    lastTime = performance.now();
    spawnTimer = 0;
    nextSpawnTime = 0;
    maxAnimals = 12;

    constructor() {
        this.scene = new THREE.Scene();

        const left = -WIDTH / 2, right = WIDTH / 2, top = HEIGHT / 2, bottom = -HEIGHT / 2;
        this.camera = new THREE.OrthographicCamera(left, right, top, bottom, -1000, 1000);
        this.camera.position.z = 10;

        this.renderer = new THREE.WebGLRenderer({antialias: true});
        this.renderer.setSize(WIDTH, HEIGHT);
        const app = document.getElementById('app')!;
        app.appendChild(this.renderer.domElement);

        // bg
        this.renderer.setClearColor(0x2b7a2b);

        // yard
        const yardGeo = new THREE.BoxGeometry(this.yardWidth, this.yardHeight);
        const yardMat = new THREE.MeshBasicMaterial({color: 0xFFFF66});
        const yardMesh = new THREE.Mesh(yardGeo, yardMat);
        this.yardCenter = new THREE.Vector2(320, -220);
        yardMesh.position.set(this.yardCenter.x, this.yardCenter.y, -1);
        this.scene.add(yardMesh);

        this.hero = new Hero(this.scene);
        this.hero.setPosition(new THREE.Vector2(0, 0));

        this.spawnInitialAnimals();

        this.setupInputs();

        requestAnimationFrame(this.loop.bind(this));
    }

    spawnInitialAnimals() {
        const n = Math.floor(Math.random() * 6) + 3;
        for (let i = 0; i < n; i++) {
            this.spawnAnimal();
        }
    }

    spawnAnimal() {
        const margin = this.safeBoundDistance;
        const x = Math.random() * (this.worldBounds.right - this.worldBounds.left - margin * 2) + this.worldBounds.left + margin;
        const y = Math.random() * (this.worldBounds.top - this.worldBounds.bottom - margin * 2) + this.worldBounds.bottom + margin;

        const a = new Animal(this.scene, Date.now() + Math.random() * 1000, new THREE.Vector2(x, y));
        this.animals.push(a);
    }

    updateSpawner(dt: number) {
        this.spawnTimer += dt;
        if (this.spawnTimer >= this.nextSpawnTime) {
            this.spawnTimer = 0;
            this.nextSpawnTime = 3 + Math.random() * 2;
            if (this.animals.length < this.maxAnimals) {
                this.spawnAnimal();
            }
        }
    }

    setupInputs() {
        const canvas = this.renderer.domElement;
        canvas.addEventListener('pointerdown', (e) => {
            this.pointerDown = true;
            const wp = this.screenToWorld(e.clientX, e.clientY);
            this.pointerPos.copy(wp);
            this.hero.target = wp.clone();
        });
        window.addEventListener('pointermove', (e) => {
            if (this.pointerDown) {
                const wp = this.screenToWorld(e.clientX, e.clientY);
                this.pointerPos.copy(wp);
                this.hero.target = wp.clone();
            }
        });
        window.addEventListener('pointerup', (e) => {
            this.pointerDown = false;
            const wp = this.screenToWorld(e.clientX, e.clientY);
            this.hero.target = wp.clone();
        });

        window.addEventListener('keydown', (e) => {
            if (e.key.toLowerCase() === 'w') this.keys.w = true;
            if (e.key.toLowerCase() === 'a') this.keys.a = true;
            if (e.key.toLowerCase() === 's') this.keys.s = true;
            if (e.key.toLowerCase() === 'd') this.keys.d = true;
            // stop browser scroll
            if (['w', 'a', 's', 'd'].includes(e.key.toLowerCase())) e.preventDefault();
        });
        window.addEventListener('keyup', (e) => {
            if (e.key.toLowerCase() === 'w') this.keys.w = false;
            if (e.key.toLowerCase() === 'a') this.keys.a = false;
            if (e.key.toLowerCase() === 's') this.keys.s = false;
            if (e.key.toLowerCase() === 'd') this.keys.d = false;
        });
    }

    screenToWorld(clientX: number, clientY: number) {
        // Convert DOM coordinates to world coordinates
        const rect = this.renderer.domElement.getBoundingClientRect();
        const x = clientX - rect.left;
        const y = clientY - rect.top;
        const worldX = x - rect.width / 2;
        const worldY = rect.height / 2 - y;
        return new THREE.Vector2(worldX, worldY);
    }

    clampToWorld(pos: THREE.Vector2) {
        pos.x = Math.max(this.worldBounds.left, Math.min(this.worldBounds.right, pos.x));
        pos.y = Math.max(this.worldBounds.bottom, Math.min(this.worldBounds.top, pos.y));
    }

    loop() {
        const now = performance.now();
        const dt = (now - this.lastTime) / 1000;
        this.lastTime = now;

        this.handleKeyboard(dt);
        this.hero.update(dt);
        this.updateAnimals(dt);
        this.updateSpawner(dt);
        this.renderer.render(this.scene, this.camera);
        requestAnimationFrame(this.loop.bind(this));
    }

    handleKeyboard(dt: number) {
        const speed = 280;
        let vx = 0, vy = 0;
        if (this.keys.w) vy += speed;
        if (this.keys.s) vy -= speed;
        if (this.keys.a) vx -= speed;
        if (this.keys.d) vx += speed;
        if (vx !== 0 || vy !== 0) {
            this.hero.velocity.set(vx, vy);
        }
    }

    updateAnimals(dt: number) {
        // detect animals near hero to join group
        for (const a of this.animals) {
            a.patrol(dt);
            // ensure patrol target stays inside world
            if (!a.following && a.patrolTarget) {
                a.patrolTarget.x = Math.max(this.worldBounds.left, Math.min(this.worldBounds.right, a.patrolTarget.x));
                a.patrolTarget.y = Math.max(this.worldBounds.bottom, Math.min(this.worldBounds.top, a.patrolTarget.y));
            }
        }
        const heroPos = new THREE.Vector2(this.hero.mesh.position.x, this.hero.mesh.position.y);
        for (const a of this.animals) {
            if (this.group.includes(a)) continue;
            const d = heroPos.distanceTo(new THREE.Vector2(a.mesh.position.x, a.mesh.position.y));
            if (d < 90 && this.group.length < this.maxGroup) {
                a.following = true;
                this.group.push(a);
            }
            const pos = new THREE.Vector2(a.mesh.position.x, a.mesh.position.y);
            this.clampToWorld(pos);
            a.setPosition(pos);
        }

        // move following animals in formation behind hero
        for (let i = 0; i < this.group.length; i++) {
            const a = this.group[i];
            const offset = new THREE.Vector2(-(i + 1) * 28, -20 + (i % 2 === 0 ? 8 : -8)); // simple formation
            const target = new THREE.Vector2(this.hero.mesh.position.x, this.hero.mesh.position.y).add(offset);
            const pos = new THREE.Vector2(a.mesh.position.x, a.mesh.position.y);
            const dir = new THREE.Vector2().subVectors(target, pos);
            const dist = dir.length();
            if (dist > 1) {
                dir.normalize().multiplyScalar(200 * dt);
                a.mesh.position.x += dir.x;
                a.mesh.position.y += dir.y;
            }
        }

        // check animals that reach yard
        for (let i = this.animals.length - 1; i >= 0; i--) {
            const a = this.animals[i];
            const pos = new THREE.Vector2(a.mesh.position.x, a.mesh.position.y);
            const halfW = this.yardWidth / 2;
            const halfH = this.yardHeight / 2;

            if (
                pos.x > this.yardCenter.x - halfW &&
                pos.x < this.yardCenter.x + halfW &&
                pos.y > this.yardCenter.y - halfH &&
                pos.y < this.yardCenter.y + halfH
            ) {
                // scored
                this.score += 1;
                this.scoreEl.innerHTML = 'Score: ' + this.score;
                // remove from scene and arrays
                this.scene.remove(a.mesh);
                this.animals.splice(i, 1);
                const gi = this.group.indexOf(a);
                if (gi >= 0) this.group.splice(gi, 1);
            }
        }
    }
}

window.addEventListener('load', () => {
    const game = new Game();
});

