import React, { useRef, useState, useEffect, useMemo, Suspense } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import RealisticDSLRCamera from './RealisticDSLRCamera';
import EmergingCard from './EmergingCard';

gsap.registerPlugin(ScrollTrigger);

/**
 * Optimized Floating Studio Particles for atmospheric depth
 * Scales count dynamically for mobile devices to reduce vertex buffer overhead
 */
function StudioParticles({ count = 75, isMobile = false }) {
  const pointsRef = useRef();
  const actualCount = isMobile ? 24 : count;

  const positions = useMemo(() => {
    const pos = new Float32Array(actualCount * 3);
    for (let i = 0; i < actualCount; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 16;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 10;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 8;
    }
    return pos;
  }, [actualCount]);

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          count={actualCount}
          array={positions}
          itemSize={3}
        />
      </bufferGeometry>
      <pointsMaterial
        size={0.035}
        color="#FFB02E"
        transparent
        opacity={0.5}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
      />
    </points>
  );
}

/**
 * Interactive 3D Camera & Emerging Photograph Cards Scene Content
 * Scroll-scrubbed emergence:
 * - Scrolling DOWN: lens mechanically assembles, aperture opens with amber flare,
 *   and photographs emerge from the lens glass out to the 4 floating corners.
 * - Scrolling UP: photographs reverse trajectory back into the camera lens and shrink to 0.
 * - 100% direct Three.js scene-graph updates via useFrame and refs for 60/120 FPS performance.
 */
function SceneContent({
  collections,
  openGalleryModal,
  isMobile,
  isTablet,
  reducedMotion,
}) {
  const isStatic = reducedMotion || isMobile;
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const [activeCardClick, setActiveCardClick] = useState(null);
  const [isEmerged, setIsEmerged] = useState(isStatic);
  const isEmergedRef = useRef(isStatic);

  const hasFivePlus = collections.length >= 5;

  // Dynamic Camera & Card layout coordinates: centered diamond on mobile, balanced arch on desktop
  const cameraPos = useMemo(() => (
    isMobile
      ? [hasFivePlus ? 0.08 : 0, 0, 0]
      : isTablet
      ? [0.22, hasFivePlus ? 0.28 : 0, 0]
      : [hasFivePlus ? 0.32 : 0.48, hasFivePlus ? 0.28 : 0, 0]
  ), [hasFivePlus, isMobile, isTablet]);

  // Camera scale: prominent centerpiece sized cleanly between side cards on mobile
  const cameraScale = isMobile
    ? (hasFivePlus ? 0.54 : 0.86)
    : isTablet
    ? (hasFivePlus ? 1.05 : 1.15)
    : (hasFivePlus ? 1.18 : 1.30);

  // Lens emergence origin in world coordinates (front of DSLR lens barrel)
  const lensOrigin = useMemo(() => [
    cameraPos[0] + 0.22,
    cameraPos[1] - 0.35,
    cameraPos[2] + 1.35,
  ], [cameraPos]);

  // Scalable, neat 3D composition coordinates for any number of collections around the camera
  const targetCoordinates = useMemo(() => {
    const total = collections.length;
    return collections.map((_, idx) => {
      if (isMobile) {
        // Mobile 5-card layout: Top 2 cards, Left 1, Right 1, Down 1 surrounding the centered camera
        if (total === 5) {
          const mobileFive = [
            { pos: [-0.86, 1.72, 0.40], rot: [0.05, 0.14, -0.02], scale: 0.68 },
            { pos: [0.86, 1.72, 0.40], rot: [0.05, -0.14, 0.02], scale: 0.68 },
            { pos: [-1.58, 0.0, 0.40], rot: [0.0, 0.18, 0.0], scale: 0.68 },
            { pos: [1.58, 0.0, 0.40], rot: [0.0, -0.18, 0.0], scale: 0.68 },
            { pos: [0.0, -1.72, 0.42], rot: [-0.05, 0.0, 0.0], scale: 0.68 },
          ];
          return mobileFive[idx];
        }

        // Scalable fallback for other card counts: Top row above camera, remaining cards centered below.
        const topCount = Math.min(2, total);
        const isTop = idx < topCount;

        if (isTop) {
          const x = topCount === 1 ? 0 : idx === 0 ? -1.00 : 1.00;
          const y = hasFivePlus ? 2.52 : 2.05;
          return {
            pos: [x, y, 0.40],
            rot: [0.06, idx === 0 ? 0.13 : -0.13, idx === 0 ? -0.02 : 0.02],
            scale: hasFivePlus ? 0.74 : 0.94,
          };
        }

        const bottomIdx = idx - topCount;
        const bottomTotal = total - topCount;
        const row = Math.floor(bottomIdx / 2);
        const col = bottomIdx % 2;
        const cardsInThisRow = Math.min(2, bottomTotal - row * 2);

        const x = cardsInThisRow === 1 ? 0 : col === 0 ? -1.00 : 1.00;
        const y = (hasFivePlus ? -0.78 : -1.15) - row * (hasFivePlus ? 1.72 : 1.55);
        const z = 0.40;

        const rotX = -0.05;
        const rotY = cardsInThisRow === 1 ? 0 : col === 0 ? 0.13 : -0.13;
        const rotZ = cardsInThisRow === 1 ? 0 : col === 0 ? -0.02 : 0.02;

        return {
          pos: [x, y, z],
          rot: [rotX, rotY, rotZ],
          scale: hasFivePlus ? 0.74 : 0.94,
        };
      }

      if (isTablet) {
        if (total === 5) {
          const tabletFive = [
            { pos: [-1.88, 1.58, 0.42], rot: [0.05, 0.20, -0.03], scale: 0.78 },
            { pos: [2.22, 1.58, 0.42], rot: [0.05, -0.20, 0.03], scale: 0.78 },
            { pos: [-1.96, -0.45, 0.42], rot: [-0.03, 0.20, 0.02], scale: 0.78 },
            { pos: [2.30, -0.45, 0.42], rot: [-0.03, -0.20, -0.02], scale: 0.78 },
            { pos: [0.17, -2.02, 0.46], rot: [-0.06, 0.0, 0.0], scale: 0.78 },
          ];
          return tabletFive[idx];
        }

        const col = idx % 2;
        const isTop = Math.floor(idx / 2) % 2 === 0;
        const rowOffset = Math.floor(idx / 4) * 0.4;
        return {
          pos: [
            col === 0 ? -1.85 : 2.30,
            (isTop ? 1.25 : -1.25) + (isTop ? rowOffset : -rowOffset),
            0.42,
          ],
          rot: [isTop ? 0.05 : -0.04, col === 0 ? 0.20 : -0.20, col === 0 ? -0.03 : 0.03],
          scale: 1.0,
        };
      }

      // Desktop layout: 5-card showcase arch framing the central DSLR camera with zero overlap
      if (total === 5) {
        const desktopFive = [
          { pos: [-2.05, 1.62, 0.48], rot: [0.05, 0.22, -0.03], scale: 0.82 },
          { pos: [2.40, 1.62, 0.48], rot: [0.05, -0.22, 0.03], scale: 0.82 },
          { pos: [-2.15, -0.45, 0.48], rot: [-0.03, 0.22, 0.02], scale: 0.82 },
          { pos: [2.50, -0.45, 0.48], rot: [-0.03, -0.22, -0.02], scale: 0.82 },
          { pos: [0.18, -2.05, 0.50], rot: [-0.06, 0.0, 0.0], scale: 0.82 },
        ];
        return desktopFive[idx];
      }

      // Fallback symmetric layout for 4 (or other counts)
      const side = idx % 2 === 0 ? 'left' : 'right';
      const isTop = Math.floor(idx / 2) % 2 === 0;
      const rowOffset = Math.floor(idx / 4) * 0.4;
      const x = side === 'left' ? -1.95 : 2.65;
      const y = (isTop ? 1.32 : -1.35) + (isTop ? rowOffset : -rowOffset);
      const z = 0.48;
      const rotX = isTop ? 0.05 : -0.05;
      const rotY = side === 'left' ? 0.22 : -0.22;
      const rotZ = side === 'left' ? -0.03 : 0.03;

      return { pos: [x, y, z], rot: [rotX, rotY, rotZ], scale: 1.0 };
    });
  }, [collections, hasFivePlus, isMobile, isTablet]);

  // Direct animation refs for camera assembly and aperture
  const cameraAnimRef = useRef({
    assembly: isStatic ? 1.0 : 0.0,
    aperture: isStatic ? 1.0 : 0.1,
    glow: 2.5,
  });

  // Direct animation refs for the floating cards (emergence position & scale)
  const cardsAnimRef = useRef(
    collections.map((_, idx) => ({
      x: isStatic ? (targetCoordinates[idx]?.pos[0] ?? lensOrigin[0]) : lensOrigin[0],
      y: isStatic ? (targetCoordinates[idx]?.pos[1] ?? lensOrigin[1]) : lensOrigin[1],
      z: isStatic ? (targetCoordinates[idx]?.pos[2] ?? lensOrigin[2]) : lensOrigin[2],
      scale: isStatic ? 1.0 : 0.001,
    }))
  );

  // References to the outer Three.js groups for direct scene-graph updates
  const cardOuterGroupRefs = useRef([]);

  // Direct 60/120 FPS Three.js transform updates without triggering React re-renders
  useFrame(() => {
    for (let i = 0; i < collections.length; i++) {
      const group = cardOuterGroupRefs.current[i];
      const anim = cardsAnimRef.current[i];
      const baseScale = targetCoordinates[i]?.scale ?? 1.0;
      if (group && anim) {
        group.position.set(anim.x, anim.y, anim.z);
        group.scale.setScalar(anim.scale * baseScale);
        group.visible = anim.scale > 0.008;
      }
    }
  });

  // ScrollTrigger Bidirectional Scroll Scrubbing Timeline (disabled on mobile for instant static view)
  useEffect(() => {
    if (isStatic) {
      cameraAnimRef.current = { assembly: 1.0, aperture: 1.0, glow: 2.5 };
      collections.forEach((_, idx) => {
        const target = targetCoordinates[idx];
        const group = cardOuterGroupRefs.current[idx];
        if (cardsAnimRef.current[idx] && target) {
          cardsAnimRef.current[idx].x = target.pos[0];
          cardsAnimRef.current[idx].y = target.pos[1];
          cardsAnimRef.current[idx].z = target.pos[2];
          cardsAnimRef.current[idx].scale = 1.0;
        }
        if (group && target) {
          group.position.set(target.pos[0], target.pos[1], target.pos[2]);
          group.scale.setScalar(target.scale ?? 1.0);
          group.visible = true;
        }
      });
      setIsEmerged(true);
      isEmergedRef.current = true;
      return;
    }

    const triggerEl = document.getElementById('work');

    const tl = gsap.timeline({
      paused: true,
      onUpdate: () => {
        // Toggle isEmerged only when state boundary is crossed to avoid re-renders
        const emerged = cardsAnimRef.current.some((c) => c && c.scale > 0.85);
        if (emerged !== isEmergedRef.current) {
          isEmergedRef.current = emerged;
          setIsEmerged(emerged);
        }
      },
    });

    // Reset initial values at progress 0
    cameraAnimRef.current.assembly = 0.0;
    cameraAnimRef.current.aperture = 0.1;
    cameraAnimRef.current.glow = 2.0;

    // 1. Mechanical Assembly of Camera Lens
    tl.to(
      cameraAnimRef.current,
      {
        assembly: 1.0,
        duration: 0.75,
        ease: 'power2.out',
      },
      0
    );

    // 2. Aperture Iris Mechanical Opening
    tl.to(
      cameraAnimRef.current,
      {
        aperture: 1.0,
        duration: 0.5,
        ease: 'power2.out',
      },
      0.35
    );

    // 3. Warm Optical Flare Flash Surge
    tl.to(
      cameraAnimRef.current,
      {
        glow: 5.5,
        duration: 0.28,
        ease: 'power1.out',
      },
      0.4
    );
    tl.to(
      cameraAnimRef.current,
      {
        glow: 2.5,
        duration: 0.42,
        ease: 'power2.inOut',
      },
      0.68
    );

    // 4. Staggered Emergence of Photos from the Lens Origin to Floating Positions
    collections.forEach((_, idx) => {
      const target = targetCoordinates[idx];
      const anim = cardsAnimRef.current[idx];
      if (!anim || !target) return;

      anim.x = lensOrigin[0];
      anim.y = lensOrigin[1];
      anim.z = lensOrigin[2];
      anim.scale = 0.001;

      const startTime = 0.5 + idx * 0.15;

      tl.to(
        anim,
        {
          x: target.pos[0],
          y: target.pos[1],
          z: target.pos[2],
          scale: 1.0,
          duration: 0.85,
          ease: 'power3.out',
        },
        startTime
      );
    });

    let st;
    if (triggerEl) {
      // Cards emerge upon reaching the Work page; reverse back into camera when scrolling up to About
      st = ScrollTrigger.create({
        trigger: triggerEl,
        start: isMobile ? 'top 80%' : 'top 80px',
        end: 'bottom 10%',
        toggleActions: 'play none none reverse',
        animation: tl,
        invalidateOnRefresh: true,
      });
    } else {
      tl.play();
    }

    // Refresh ScrollTrigger to calculate exact DOM positions
    ScrollTrigger.refresh();

    return () => {
      st?.kill();
      tl.kill();
    };
  }, [cameraPos, collections, isMobile, isStatic, lensOrigin, targetCoordinates]);

  // Handle cinematic card selection transition into that specific gallery modal (instant on mobile)
  const handleCardClick = (categoryTitle, idx) => {
    if (isMobile) {
      openGalleryModal(categoryTitle);
      return;
    }
    setActiveCardClick(idx);
    setTimeout(() => {
      openGalleryModal(categoryTitle);
      setTimeout(() => setActiveCardClick(null), 260);
    }, 180);
  };

  return (
    <>
      {/* Cinematic Studio Lighting */}
      <ambientLight intensity={1.1} />

      <directionalLight
        position={[-3, 4, 6]}
        intensity={2.6}
        color="#FFF5E5"
      />

      <directionalLight
        position={[3.5, 2.5, 5]}
        intensity={1.8}
        color="#FFECD2"
      />

      <directionalLight
        position={[4, -2, -3]}
        intensity={4.5}
        color="#FF9800"
      />

      {/* Atmospheric Studio Dust Particles */}
      <StudioParticles isMobile={isMobile} />

      {/* Central DSLR Camera */}
      <group position={cameraPos} scale={cameraScale}>
        <RealisticDSLRCamera
          reducedMotion={isStatic}
          showHand={false}
          cameraAnimRef={cameraAnimRef}
        />
      </group>

      {/* Photography Collections Floating Cards */}
      {collections.map((item, idx) => {
        const target = targetCoordinates[idx];
        return (
          <group
            key={item.id}
            ref={(el) => (cardOuterGroupRefs.current[idx] = el)}
            position={isStatic ? target.pos : lensOrigin}
            scale={isStatic ? (target?.scale ?? 1.0) : 0.001}
            visible={isStatic}
          >
            <EmergingCard
              item={item}
              index={idx}
              targetRotation={target.rot}
              isOtherHovered={hoveredIdx !== null && hoveredIdx !== idx}
              isSelected={activeCardClick === idx}
              isOtherSelected={activeCardClick !== null && activeCardClick !== idx}
              onHover={(i) => setHoveredIdx(i)}
              onUnhover={() => setHoveredIdx(null)}
              onClick={() => handleCardClick(item.title, idx)}
              reducedMotion={isStatic}
              isEmerged={isEmerged}
            />
          </group>
        );
      })}
    </>
  );
}

/**
 * Main 3D Canvas Container
 * Uses demand-based rendering when off-screen to preserve 100% GPU/CPU
 */
export default function CameraScene({ collections, openGalleryModal, isMobile: isMobileProp }) {
  const containerRef = useRef(null);
  const [isMobile, setIsMobile] = useState(() => (
    isMobileProp !== undefined
      ? isMobileProp
      : typeof window !== 'undefined'
      ? window.innerWidth < 768
      : false
  ));
  const [isTablet, setIsTablet] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [isSectionInView, setIsSectionInView] = useState(false);

  useEffect(() => {
    const checkResponsive = () => {
      const width = window.innerWidth;
      setIsMobile(isMobileProp !== undefined ? isMobileProp : width < 768);
      setIsTablet(width >= 768 && width < 1024);
    };

    checkResponsive();
    window.addEventListener('resize', checkResponsive, { passive: true });

    const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mql.matches);

    return () => window.removeEventListener('resize', checkResponsive);
  }, [isMobileProp]);

  // Demand-based rendering observer: Pauses Three.js render loop when offscreen
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsSectionInView(entry.isIntersecting);
      },
      { threshold: 0.05, rootMargin: '300px 0px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const hasFivePlus = collections.length >= 5;

  return (
    <div
      ref={containerRef}
      className="relative w-full h-[500px] sm:h-[760px] lg:h-[750px] xl:h-[790px] select-none"
    >
      <Canvas
        frameloop={isMobile ? 'demand' : isSectionInView ? 'always' : 'demand'}
        camera={{
          position: [
            0,
            0,
            isMobile
              ? (hasFivePlus ? 7.2 : 8.2)
              : isTablet
              ? (hasFivePlus ? 9.4 : 8.6)
              : (hasFivePlus ? 9.4 : 8.8),
          ],
          fov: isMobile ? (hasFivePlus ? 56 : 54) : isTablet ? 48 : 46,
        }}
        gl={{
          antialias: !isMobile, // Disable expensive MSAA on mobile for 2x performance
          alpha: true,
          powerPreference: 'high-performance',
          stencil: false,
          depth: true,
        }}
        dpr={[1, isMobile ? 1.2 : 1.5]}
        className="w-full h-full"
      >
        <Suspense fallback={null}>
          <SceneContent
            collections={collections}
            openGalleryModal={openGalleryModal}
            isMobile={isMobile}
            isTablet={isTablet}
            reducedMotion={reducedMotion}
          />
        </Suspense>
      </Canvas>
    </div>
  );
}
