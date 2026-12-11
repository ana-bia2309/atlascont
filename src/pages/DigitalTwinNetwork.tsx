import { useEffect, useRef } from "react";
import * as THREE from "three";

/**
 * Fundo animado "Digital Twin": rede de partículas conectadas por linhas,
 * com "pacotes de dados" trafegando entre os nós.
 *
 * - Perto do mouse (ou do dedo), pontos e linhas acendem em roxo, como uma lanterna.
 * - De vez em quando um ponto "pulsa" com um anel suave: um equipamento dando sinal.
 * - A câmera balança devagar sozinha, então a rede fica viva mesmo sem mexer o mouse.
 * - Leve: menos pontos no celular, pausa com a aba escondida e fica parada para quem
 *   desativou animações no aparelho.
 *
 * Uso: <DigitalTwinNetwork className="absolute inset-0 z-0" />
 */
export default function DigitalTwinNetwork({ className = "" }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    const pequeno = width < 768;
    const semMovimento = typeof window.matchMedia === "function"
      && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // ── Cena / câmera / renderizador ───────────────────────────────────────
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 1000);
    camera.position.set(0, 30, 40);
    camera.lookAt(0, 0, 0);

    // Alguns computadores não têm WebGL (placa de vídeo antiga, aceleração de hardware
    // desligada, máquina virtual ou política da empresa). Sem isso o Three.js dá erro e
    // derrubava a tela inteira (login e página inicial ficavam em branco).
    // Nesse caso o fundo animado simplesmente não aparece.
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    } catch {
      canvas.style.display = "none";
      return;
    }
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, pequeno ? 1.5 : 2));

    // Cores alinhadas à identidade visual do Atlas Control
    // (mesma paleta "Ardósia com toque violeta" usada nos relatórios PDF e no restante do app)
    const colorBlue = new THREE.Color("#5B4FE0"); // indigo primário
    const colorPurple = new THREE.Color("#6C6498"); // navy-mid
    const colorLight = new THREE.Color("#9A93C4"); // navy-mid clareado, pra manter contraste no fundo claro do login
    const colorGlow = new THREE.Color("#5B4FE0");

    // ── Nós (infraestrutura) ────────────────────────────────────────────────
    const nodeCount = pequeno ? 220 : 400;
    const gridSize = pequeno ? 46 : 60;
    const positions: number[] = [];
    const colors: number[] = [];
    const sizes: number[] = [];
    const nodes: { x: number; y: number; z: number; id: number; connections: number[] }[] = [];

    for (let i = 0; i < nodeCount; i++) {
      const x = (Math.random() - 0.5) * gridSize;
      const z = (Math.random() - 0.5) * gridSize;
      const y = Math.random() < 0.2 ? Math.random() * 10 : Math.random() * 0.5;

      positions.push(x, y, z);

      let c = y > 2 ? colorBlue : colorLight;
      if (Math.random() < 0.1) c = colorPurple;
      colors.push(c.r, c.g, c.b);
      sizes.push(Math.random() * 1.5 + 0.5);

      nodes.push({ x, y, z, id: i, connections: [] });
    }

    // Posição do mouse projetada no "chão" da rede (a lanterna)
    const uniformesComuns = {
      uMouse: { value: new THREE.Vector3(0, 0, 0) },
      uMouseOn: { value: 0 },
      uGlow: { value: colorGlow },
    };

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geometry.setAttribute("size", new THREE.Float32BufferAttribute(sizes, 1));

    const pointMaterial = new THREE.ShaderMaterial({
      uniforms: { time: { value: 0 }, ...uniformesComuns },
      vertexShader: `
        attribute float size;
        attribute vec3 color;
        varying vec3 vColor;
        varying float vGlow;
        uniform float time;
        uniform vec3 uMouse;
        uniform float uMouseOn;
        uniform vec3 uGlow;
        void main() {
          float glow = uMouseOn * (1.0 - smoothstep(0.0, 9.0, distance(position.xz, uMouse.xz)));
          vGlow = glow;
          vColor = mix(color, uGlow, glow);
          float pulse = sin(position.x * 1.0 + time * 0.5) * 0.15 + 1.0;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = size * pulse * (1.0 + glow * 1.4) * (100.0 / -mvPosition.z);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vGlow;
        void main() {
          float d = distance(gl_PointCoord, vec2(0.5));
          if (d > 0.5) discard;
          float alpha = smoothstep(0.5, 0.1, d);
          gl_FragColor = vec4(vColor, alpha * (0.8 + vGlow * 0.2));
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });

    const particles = new THREE.Points(geometry, pointMaterial);
    scene.add(particles);

    // ── Linhas de conexão (acendem perto do mouse) ──────────────────────────
    const lineMaterial = new THREE.ShaderMaterial({
      uniforms: { uBase: { value: new THREE.Color("#6C6498") }, ...uniformesComuns },
      vertexShader: `
        uniform vec3 uMouse;
        uniform float uMouseOn;
        varying float vGlow;
        void main() {
          vGlow = uMouseOn * (1.0 - smoothstep(0.0, 8.0, distance(position.xz, uMouse.xz)));
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uBase;
        uniform vec3 uGlow;
        varying float vGlow;
        void main() {
          gl_FragColor = vec4(mix(uBase, uGlow, vGlow), 0.15 + vGlow * 0.55);
        }
      `,
      transparent: true,
      depthWrite: false,
    });

    const linePositions: number[] = [];
    const connectionDistance = 6.0;

    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const dx = nodes[i].x - nodes[j].x;
        const dy = nodes[i].y - nodes[j].y;
        const dz = nodes[i].z - nodes[j].z;
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);

        if (dist < connectionDistance) {
          linePositions.push(nodes[i].x, nodes[i].y, nodes[i].z, nodes[j].x, nodes[j].y, nodes[j].z);
          nodes[i].connections.push(j);
          nodes[j].connections.push(i);
        }
      }
    }

    const lineGeometry = new THREE.BufferGeometry();
    lineGeometry.setAttribute("position", new THREE.Float32BufferAttribute(linePositions, 3));
    const lines = new THREE.LineSegments(lineGeometry, lineMaterial);
    scene.add(lines);

    // ── Pacotes de dados (luzes viajando pelas conexões) ────────────────────
    const packetCount = pequeno ? 24 : 40;
    const packetGeo = new THREE.SphereGeometry(0.15, 8, 8);
    const packetMat = new THREE.MeshBasicMaterial({ color: 0x5b4fe0 });
    const packets: {
      mesh: THREE.Mesh;
      currentNode: number;
      targetNode: number;
      progress: number;
      speed: number;
    }[] = [];

    for (let i = 0; i < packetCount; i++) {
      const mesh = new THREE.Mesh(packetGeo, packetMat);
      scene.add(mesh);
      packets.push({
        mesh,
        currentNode: Math.floor(Math.random() * nodes.length),
        targetNode: -1,
        progress: 0,
        speed: Math.random() * 0.02 + 0.01,
      });
    }

    // ── Sinais dos equipamentos (anéis que se abrem e somem) ────────────────
    const coresSinal = [new THREE.Color("#10b981"), new THREE.Color("#5B4FE0"), new THREE.Color("#10b981"), new THREE.Color("#f59e0b")];
    const ringGeo = new THREE.RingGeometry(0.78, 1, 48);
    const sinais = Array.from({ length: 6 }, () => {
      const mat = new THREE.MeshBasicMaterial({ color: coresSinal[0], transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      scene.add(mesh);
      return { mesh, mat, inicio: -1 };
    });
    const DURACAO_SINAL = 2.6;
    let proximoSinal = 0.6;
    let corSinal = 0;
    const dispararSinal = (agora: number) => {
      const livre = sinais.find((s) => s.inicio < 0);
      if (!livre) return;
      // Prefere pontos mais perto do centro (onde a pessoa está olhando)
      const n = nodes[Math.floor(Math.random() * nodes.length)];
      if (Math.abs(n.x) > gridSize * 0.38 || Math.abs(n.z) > gridSize * 0.38) return;
      livre.mesh.position.set(n.x, n.y + 0.02, n.z);
      livre.mat.color.copy(coresSinal[corSinal++ % coresSinal.length]);
      livre.inicio = agora;
      livre.mesh.visible = true;
    };

    // ── Mouse / dedo: parallax + lanterna ───────────────────────────────────
    let targetCameraX = 0;
    let targetCameraY = 30;
    const raycaster = new THREE.Raycaster();
    const chao = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const ndc = new THREE.Vector2(9, 9);
    let mouseAtivo = false;
    let ultimoMovimento = 0;
    const alvoMouse = new THREE.Vector3();

    const handlePointerMove = (event: PointerEvent) => {
      targetCameraX = (event.clientX - width / 2) * 0.003;
      targetCameraY = 30 + (event.clientY - height / 2) * 0.003;
      ndc.set((event.clientX / width) * 2 - 1, -(event.clientY / height) * 2 + 1);
      mouseAtivo = true;
      ultimoMovimento = performance.now();
    };
    const handlePointerLeave = () => { mouseAtivo = false; };

    const handleResize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
      if (semMovimento) renderer.render(scene, camera);
    };

    document.addEventListener("pointermove", handlePointerMove, { passive: true });
    document.documentElement.addEventListener("mouseleave", handlePointerLeave);
    window.addEventListener("resize", handleResize);

    // ── Loop de animação ─────────────────────────────────────────────────────
    // Tempo próprio: não "pula" quando a aba volta a ficar visível
    let tempo = 0;
    let ultimoQuadro = 0;
    let frameId = 0;
    let rodando = false;

    const animate = () => {
      frameId = requestAnimationFrame(animate);
      const agoraMs = performance.now();
      tempo += Math.min(0.05, (agoraMs - ultimoQuadro) / 1000);
      ultimoQuadro = agoraMs;
      const t = tempo;

      pointMaterial.uniforms.time.value = t;

      // Balanço lento da câmera + parallax do mouse
      const balanco = Math.sin(t * 0.06) * 4;
      camera.position.x += (targetCameraX + balanco - camera.position.x) * 0.03;
      camera.position.y += (targetCameraY - camera.position.y) * 0.03;
      camera.lookAt(0, 0, 0);

      // Lanterna: acende perto do ponteiro e apaga devagar quando ele para ou sai
      const parado = performance.now() - ultimoMovimento > 4000;
      const alvoIntensidade = mouseAtivo && !parado ? 1 : 0;
      uniformesComuns.uMouseOn.value += (alvoIntensidade - uniformesComuns.uMouseOn.value) * 0.06;
      if (mouseAtivo) {
        raycaster.setFromCamera(ndc, camera);
        if (raycaster.ray.intersectPlane(chao, alvoMouse)) {
          uniformesComuns.uMouse.value.lerp(alvoMouse, 0.18);
        }
      }

      packets.forEach((p) => {
        const start = nodes[p.currentNode];

        if (p.targetNode === -1) {
          if (start.connections.length > 0) {
            p.targetNode = start.connections[Math.floor(Math.random() * start.connections.length)];
          } else {
            p.currentNode = Math.floor(Math.random() * nodes.length);
            return;
          }
        }

        const target = nodes[p.targetNode];
        p.progress += p.speed;

        if (p.progress >= 1.0) {
          p.currentNode = p.targetNode;
          p.targetNode = -1;
          p.progress = 0;
        } else {
          p.mesh.position.x = start.x + (target.x - start.x) * p.progress;
          p.mesh.position.y = start.y + (target.y - start.y) * p.progress;
          p.mesh.position.z = start.z + (target.z - start.z) * p.progress;
          p.mesh.position.y += Math.sin(p.progress * Math.PI) * 0.5;
        }
      });

      // Sinais dos equipamentos
      if (t >= proximoSinal) {
        dispararSinal(t);
        proximoSinal = t + 0.9 + Math.random() * 1.4;
      }
      for (const s of sinais) {
        if (s.inicio < 0) continue;
        const k = (t - s.inicio) / DURACAO_SINAL;
        if (k >= 1) { s.inicio = -1; s.mesh.visible = false; continue; }
        const escala = 0.3 + k * 3.2;
        s.mesh.scale.set(escala, escala, escala);
        s.mat.opacity = 0.7 * (1 - k) * (1 - k);
      }

      renderer.render(scene, camera);
    };

    const ligar = () => {
      if (rodando || semMovimento) return;
      rodando = true;
      ultimoQuadro = performance.now();
      animate();
    };
    const desligar = () => {
      rodando = false;
      cancelAnimationFrame(frameId);
    };
    const handleVisibilidade = () => { if (document.hidden) desligar(); else ligar(); };
    document.addEventListener("visibilitychange", handleVisibilidade);

    if (semMovimento) renderer.render(scene, camera);
    else if (!document.hidden) ligar();

    // ── Limpeza ──────────────────────────────────────────────────────────────
    return () => {
      desligar();
      document.removeEventListener("pointermove", handlePointerMove);
      document.documentElement.removeEventListener("mouseleave", handlePointerLeave);
      document.removeEventListener("visibilitychange", handleVisibilidade);
      window.removeEventListener("resize", handleResize);

      geometry.dispose();
      pointMaterial.dispose();
      lineGeometry.dispose();
      lineMaterial.dispose();
      packetGeo.dispose();
      packetMat.dispose();
      ringGeo.dispose();
      sinais.forEach((s) => s.mat.dispose());
      renderer.dispose();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className={className}
      style={{
        pointerEvents: "auto",
        // A rede some aos poucos nas bordas da tela
        maskImage: "radial-gradient(ellipse 85% 80% at 50% 55%, #000 55%, transparent 100%)",
        WebkitMaskImage: "radial-gradient(ellipse 85% 80% at 50% 55%, #000 55%, transparent 100%)",
      }}
      aria-hidden="true"
    />
  );
}
