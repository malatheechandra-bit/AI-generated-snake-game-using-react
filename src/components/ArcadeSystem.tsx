import { useState, useRef, useEffect, MouseEvent } from 'react';
import { Play, Pause, SkipForward, SkipBack, Volume2, VolumeX, SquareSquare } from 'lucide-react';

const TRACKS = [
  { id: 1, title: 'SYNTH_WAVE_01.ai', url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3', color: '#00ffff', colorClass: 'text-neon-cyan' },
  { id: 2, title: 'NEON_DREAMS_02.ai', url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-8.mp3', color: '#ff00ff', colorClass: 'text-neon-pink' },
  { id: 3, title: 'CYBER_GRID_03.ai', url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-16.mp3', color: '#00ff00', colorClass: 'text-neon-green' },
];

const GRID_SIZE = 25;
const INITIAL_TICK_RATE = 150;

type Point = { x: number; y: number };
type Particle = { x: number; y: number; vx: number; vy: number; color: string; life: number; maxLife: number; size: number };

export function ArcadeSystem() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);

  // Audio State (Managed via React since it ties to generic UI elements)
  const [currentTrack, setCurrentTrack] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [audioProgress, setAudioProgress] = useState(0);

  // Game UI State (Minimal React state to bridge the canvas)
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(0);
  const [status, setStatus] = useState<'IDLE' | 'PLAYING' | 'GAMEOVER'>('IDLE');

  // Core Game State (Mutable refs for performance in requestAnimationFrame loop)
  const game = useRef({
    snake: [{ x: 12, y: 12 }] as Point[],
    direction: { x: 0, y: 0 },
    nextDirection: { x: 0, y: 0 },
    food: { x: 20, y: 12 },
    particles: [] as Particle[],
    shakeFrames: 0,
    lastTick: 0,
    tickRate: INITIAL_TICK_RATE,
  });

  // Controls Event Listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Prevent default scrolling for game keys
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "w", "o", "a", "s", "d"].includes(e.key)) {
        e.preventDefault();
      }

      if (status === 'GAMEOVER') return;

      const { direction, nextDirection } = game.current;

      let dx = nextDirection.x;
      let dy = nextDirection.y;
      let inputDetected = false;

      switch (e.key) {
        case 'ArrowUp':
        case 'w':
          if (direction.y !== 1) { dx = 0; dy = -1; inputDetected = true; }
          break;
        case 'ArrowDown':
        case 's':
          if (direction.y !== -1) { dx = 0; dy = 1; inputDetected = true; }
          break;
        case 'ArrowLeft':
        case 'a':
          if (direction.x !== 1) { dx = -1; dy = 0; inputDetected = true; }
          break;
        case 'ArrowRight':
        case 'd':
          if (direction.x !== -1) { dx = 1; dy = 0; inputDetected = true; }
          break;
      }

      if (inputDetected) {
        game.current.nextDirection = { x: dx, y: dy };
        if (status === 'IDLE') {
          setStatus('PLAYING');
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [status]);

  const generateFood = (snake: Point[]) => {
    let newFood: Point = { x: 0, y: 0 };
    while (true) {
      newFood = {
        x: Math.floor(Math.random() * GRID_SIZE),
        y: Math.floor(Math.random() * GRID_SIZE),
      };
      if (!snake.some(s => s.x === newFood.x && s.y === newFood.y)) {
        break;
      }
    }
    return newFood;
  };

  const spawnExplosion = (x: number, y: number, color: string, count: number = 20) => {
    for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = Math.random() * 8 + 2;
        const life = Math.random() * 20 + 10;
        game.current.particles.push({
            x: x * (1000 / GRID_SIZE) + (1000 / GRID_SIZE) / 2, // Map to internal 1000x1000
            y: y * (1000 / GRID_SIZE) + (1000 / GRID_SIZE) / 2,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            color,
            life,
            maxLife: life,
            size: Math.random() * 10 + 5
        });
    }
  };

  const spawnDieExplosion = (snake: Point[]) => {
      snake.forEach((s) => spawnExplosion(s.x, s.y, '#ff0000', 5));
  };

  const rebootSystem = () => {
    game.current = {
      ...game.current,
      snake: [{ x: 12, y: 12 }],
      direction: { x: 0, y: 0 },
      nextDirection: { x: 0, y: 0 },
      food: generateFood([{ x: 12, y: 12 }]),
      particles: [],
      shakeFrames: 0,
      tickRate: INITIAL_TICK_RATE,
    };
    setScore(0);
    setStatus('IDLE');
  };

  // Main Canvas Render and Game Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;
    let lastTime = performance.now();

    const loop = (time: number) => {
        animationFrameId = requestAnimationFrame(loop);
        const g = game.current;

        // --- UPDATE LOGIC ---
        if (status === 'PLAYING') {
            const dt = time - lastTime;
            
            // Snake Logic Tick
            if (dt >= g.tickRate) {
                lastTime = time - (time % g.tickRate);
                
                g.direction = g.nextDirection;
                const head = g.snake[0];
                const newHead = {
                  x: head.x + g.direction.x,
                  y: head.y + g.direction.y,
                };

                // Wall Collision
                if (newHead.x < 0 || newHead.x >= GRID_SIZE || newHead.y < 0 || newHead.y >= GRID_SIZE) {
                    setStatus('GAMEOVER');
                    g.shakeFrames = 20; // JUICE: Screen shake
                    spawnDieExplosion(g.snake);
                } 
                // Self Collision
                else if (g.snake.some(seg => seg.x === newHead.x && seg.y === newHead.y)) {
                    setStatus('GAMEOVER');
                    g.shakeFrames = 20;
                    spawnDieExplosion(g.snake);
                } 
                else {
                    const newSnake = [newHead, ...g.snake];
                    
                    // Eat Food
                    if (newHead.x === g.food.x && newHead.y === g.food.y) {
                        setScore(s => s + 10);
                        // JUICE: Food particles color based on current track
                        spawnExplosion(g.food.x, g.food.y, TRACKS[currentTrack].color, 30); 
                        g.food = generateFood(newSnake);
                        g.tickRate = Math.max(50, g.tickRate - 2); // get faster
                    } else {
                        newSnake.pop();
                    }
                    g.snake = newSnake;
                }
            }
        } else {
            // Keep timer updated so we don't jump when starting
            lastTime = time;
        }

        // Particle Physics Update
        for (let i = g.particles.length - 1; i >= 0; i--) {
            const p = g.particles[i];
            p.x += p.vx;
            p.y += p.vy;
            p.vy += 0.2; // slight gravity
            p.life--;
            if (p.life <= 0) g.particles.splice(i, 1);
        }

        // Shake Update
        let dx = 0, dy = 0;
        if (g.shakeFrames > 0) {
            const intensity = g.shakeFrames;
            dx = (Math.random() - 0.5) * intensity * 2;
            dy = (Math.random() - 0.5) * intensity * 2;
            g.shakeFrames--;
        }

        // --- RENDER LOGIC ---
        // We use an internal coordinate system of 1000x1000 and scale to canvas resolution
        ctx.save();
        
        ctx.fillStyle = '#050510';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        
        // Scale to 1000x1000 virtual resolution, apply shake
        const scaleX = canvas.width / 1000;
        const scaleY = canvas.height / 1000;
        ctx.scale(scaleX, scaleY);
        ctx.translate(dx, dy);

        const tileSize = 1000 / GRID_SIZE;

        // Draw Grid Glow
        ctx.strokeStyle = 'rgba(0, 255, 255, 0.05)';
        ctx.lineWidth = 1;
        for (let i = 0; i <= GRID_SIZE; i++) {
            ctx.beginPath(); ctx.moveTo(i * tileSize, 0); ctx.lineTo(i * tileSize, 1000); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(0, i * tileSize); ctx.lineTo(1000, i * tileSize); ctx.stroke();
        }

        if (status !== 'GAMEOVER') {
            // Draw Food
             ctx.fillStyle = TRACKS[currentTrack].color;
             ctx.shadowBlur = 30;
             ctx.shadowColor = TRACKS[currentTrack].color;
             // Pulsating radius
             const radiusOffset = Math.sin(time / 150) * 4;
             ctx.beginPath();
             ctx.arc(
                 g.food.x * tileSize + tileSize/2, 
                 g.food.y * tileSize + tileSize/2, 
                 tileSize/3 + radiusOffset, 0, Math.PI * 2
             );
             ctx.fill();
             ctx.shadowBlur = 0;

            // Draw Snake
            g.snake.forEach((seg, index) => {
                ctx.fillStyle = index === 0 ? '#ffffff' : TRACKS[currentTrack].color;
                if (index === 0) {
                    ctx.shadowBlur = 20;
                    ctx.shadowColor = '#ffffff';
                } else {
                    ctx.shadowBlur = 10;
                    ctx.shadowColor = TRACKS[currentTrack].color;
                }
                const gap = 2;
                ctx.fillRect(seg.x * tileSize + gap, seg.y * tileSize + gap, tileSize - gap*2, tileSize - gap*2);
            });
            ctx.shadowBlur = 0;
        }

        // Draw Particles
        g.particles.forEach(p => {
             ctx.fillStyle = p.color;
             ctx.globalAlpha = p.life / p.maxLife;
             ctx.beginPath();
             ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
             ctx.fill();
             ctx.globalAlpha = 1.0;
        });

        ctx.restore();
    };

    animationFrameId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animationFrameId);

  }, [status, currentTrack]); // Re-bind if status dictates it or tracks change for color

  // Track highscore
  useEffect(() => {
    if (status === 'GAMEOVER' && score > highScore) {
      setHighScore(score);
    }
  }, [status, score, highScore]);

  // Audio Side Effects
  useEffect(() => {
    if (isPlaying) {
      audioRef.current?.play().catch(() => setIsPlaying(false));
    } else {
      audioRef.current?.pause();
    }
  }, [isPlaying, currentTrack]);

  const handleTimeUpdate = () => {
    if (audioRef.current) {
      const p = (audioRef.current.currentTime / audioRef.current.duration) * 100;
      setAudioProgress(p || 0);
    }
  };

  const nextTrack = () => {
    setCurrentTrack((prev) => (prev + 1) % TRACKS.length);
    setIsPlaying(true);
  };

  const prevTrack = () => {
    setCurrentTrack((prev) => (prev - 1 + TRACKS.length) % TRACKS.length);
    setIsPlaying(true);
  };

  return (
    <div className="w-screen h-screen bg-[#020202] flex items-center justify-center p-2 sm:p-8 overflow-hidden font-mono">
      {/* Immersive CRT Game Container - scales to fit maintaining aspect ratio */}
      <div className="relative w-full max-w-7xl aspect-[4/3] md:aspect-[16/9] bg-[#050505] border border-zinc-800 rounded-lg overflow-hidden shrink-0 flex flex-col md:flex-row shadow-[0_0_50px_rgba(0,0,0,0.8)] crt-overlay screen-curvature">
        
        <div className="crt-scanline"></div>

        <audio
          ref={audioRef}
          src={TRACKS[currentTrack].url}
          onTimeUpdate={handleTimeUpdate}
          onEnded={nextTrack}
        />

        {/* HUD Overlay for mobile, or left panel for desktop */}
        <div className="w-full md:w-[320px] shrink-0 border-b md:border-b-0 md:border-r border-zinc-900 bg-zinc-950/80 backdrop-blur flex flex-col p-6 z-20">
          <div className="mb-8">
            <h1 className="text-xl md:text-2xl font-bold tracking-widest text-zinc-300 mb-1">TERMINAL</h1>
            <h2 className={`text-xs font-bold uppercase tracking-[0.3em] ${TRACKS[currentTrack].colorClass} drop-shadow-[0_0_5px_currentColor]`}>
              A/V System Link
            </h2>
          </div>

          <div className="space-y-6 flex-1">
            {/* Score HUD */}
            <div className="p-4 bg-black border border-zinc-800 rounded">
                <div className="text-[10px] text-zinc-500 uppercase tracking-widest mb-1">Current Score</div>
                <div className="text-3xl font-bold text-white mb-4">{score.toString().padStart(6, '0')}</div>
                
                <div className="text-[10px] text-zinc-500 uppercase tracking-widest mb-1">High Score</div>
                <div className="text-xl text-zinc-400">{highScore.toString().padStart(6, '0')}</div>
            </div>

            {/* Audio Interface */}
            <div className="p-4 bg-black border border-zinc-800 rounded space-y-4">
                <div className="text-[10px] text-zinc-500 uppercase tracking-widest mb-2 flex justify-between items-center">
                    <span>Audio Stream</span>
                    <SquareSquare className={`w-3 h-3 ${isPlaying ? TRACKS[currentTrack].colorClass + ' animate-pulse' : 'text-zinc-600'}`} />
                </div>
                
                <div className={`font-bold overflow-hidden text-ellipsis whitespace-nowrap text-sm ${TRACKS[currentTrack].colorClass}`}>
                  {TRACKS[currentTrack].title}
                </div>

                <div 
                    className="h-1 bg-zinc-900 cursor-pointer relative"
                    onClick={(e) => {
                        if(!audioRef.current) return;
                        const rect = e.currentTarget.getBoundingClientRect();
                        const percent = (e.clientX - rect.left) / rect.width;
                        audioRef.current.currentTime = percent * audioRef.current.duration;
                    }}
                >
                    <div className="h-full bg-zinc-200 transition-all duration-75" style={{width: `${audioProgress}%`}}></div>
                </div>

                <div className="flex justify-between items-center pt-2">
                    <button onClick={() => {
                        setIsMuted(!isMuted);
                        if(audioRef.current) audioRef.current.muted = !isMuted;
                    }} className="text-zinc-500 hover:text-white">
                        {isMuted ? <VolumeX className="w-4 h-4"/> : <Volume2 className="w-4 h-4"/>}
                    </button>
                    <div className="flex gap-4">
                        <button onClick={prevTrack} className="text-zinc-500 hover:text-white"><SkipBack className="w-4 h-4" fill="currentColor"/></button>
                        <button onClick={() => setIsPlaying(!isPlaying)} className={`text-zinc-300 hover:text-white ${isPlaying ? 'drop-shadow-[0_0_8px_currentColor] '+TRACKS[currentTrack].colorClass : ''}`}>
                            {isPlaying ? <Pause className="w-5 h-5" fill="currentColor"/> : <Play className="w-5 h-5 ml-0.5" fill="currentColor"/>}
                        </button>
                        <button onClick={nextTrack} className="text-zinc-500 hover:text-white"><SkipForward className="w-4 h-4" fill="currentColor"/></button>
                    </div>
                </div>
            </div>
          </div>
          
          <div className="mt-4 pt-4 border-t border-zinc-900 text-center md:text-left text-[10px] text-zinc-600 tracking-widest uppercase">
            System Online
          </div>
        </div>

        {/* Central Game Area */}
        <div className="relative flex-1 bg-black flex items-center justify-center p-4">
           {/* Responsive canvas keeping internal 1000x1000 coordinate system rendering */}
           <canvas 
              ref={canvasRef}
              width={1000}
              height={1000}
              className="w-full h-full object-contain pointer-events-none" 
           />

           {status !== 'PLAYING' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 backdrop-blur-sm z-20 pointer-events-none">
                  {status === 'GAMEOVER' ? (
                      <>
                        <h2 className="text-4xl md:text-6xl font-bold bg-clip-text text-transparent bg-gradient-to-t from-red-600 to-red-400 mb-2 drop-shadow-[0_0_20px_rgba(255,0,0,0.5)]">
                          FATAL ERROR
                        </h2>
                        <p className="text-zinc-400 tracking-widest mb-8">CONNECTION LOST</p>
                        <button onClick={rebootSystem} className="pointer-events-auto px-6 py-2 border-2 border-red-500 text-red-500 hover:bg-red-500 hover:text-black transition-colors uppercase tracking-[0.2em] text-sm">
                          Reboot Sequence
                        </button>
                      </>
                  ) : (
                      <>
                        <h2 className="text-2xl font-bold text-white mb-6 tracking-widest drop-shadow-[0_0_10px_rgba(255,255,255,0.5)]">
                          AWAITING INPUT
                        </h2>
                        <div className="flex gap-2 opacity-50 mb-4 text-xs font-bold">
                            <span className="px-2 py-1 border border-zinc-600 rounded">W</span>
                            <span className="px-2 py-1 border border-zinc-600 rounded">A</span>
                            <span className="px-2 py-1 border border-zinc-600 rounded">S</span>
                            <span className="px-2 py-1 border border-zinc-600 rounded">D</span>
                        </div>
                        <p className={`text-[10px] uppercase tracking-widest animate-pulse ${TRACKS[currentTrack].colorClass}`}>
                          Engage to start visual link
                        </p>
                      </>
                  )}
              </div>
           )}
        </div>

      </div>
    </div>
  );
}
