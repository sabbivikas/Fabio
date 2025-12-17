import { useState, useRef, useEffect, useCallback } from 'react';
import { GoogleGenAI, LiveServerMessage, Modality, Type, FunctionDeclaration } from '@google/genai';
import { StylistState, HairStats, LogMessage } from '../types';
import { createPcmBlob, decode, decodeAudioData, blobToBase64 } from '../utils/audioUtils';

const MODEL_NAME = 'gemini-2.5-flash-native-audio-preview-09-2025';

// Define the tool for rating hair
const rateHairTool: FunctionDeclaration = {
  name: 'rateHair',
  description: 'Update the visual hair rating meter and vibe check based on what you see.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      rating: {
        type: Type.NUMBER,
        description: 'Rating of the hair from 1 to 10.',
      },
      vibe: {
        type: Type.STRING,
        description: 'A 1-3 word description of the current hair vibe (e.g., "Messy Chic", "Bed Head", "Red Carpet Ready").',
      },
      critique: {
        type: Type.STRING,
        description: 'A short, punchy summary of your critique.',
      },
    },
    required: ['rating', 'vibe', 'critique'],
  },
};

export const useLiveStylist = () => {
  const [status, setStatus] = useState<StylistState>(StylistState.IDLE);
  const [hairStats, setHairStats] = useState<HairStats>({ rating: 5, vibe: 'Pending...', critique: 'Waiting for camera...' });
  const [isTalking, setIsTalking] = useState(false);
  const [logs, setLogs] = useState<LogMessage[]>([]);

  // Refs for audio/video handling
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const inputContextRef = useRef<AudioContext | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const sessionPromiseRef = useRef<Promise<any> | null>(null);
  const frameIntervalRef = useRef<number | null>(null);
  
  // Ref for the user's click target {x, y} (0-1 normalized)
  const focusPointRef = useRef<{x: number, y: number} | null>(null);
  
  // Use a set to track active audio sources for cancellation
  const audioSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());

  const addLog = (role: 'user' | 'model' | 'system', text: string) => {
    setLogs((prev) => [...prev.slice(-4), { role, text, timestamp: Date.now() }]);
  };

  const connect = async () => {
    try {
      setStatus(StylistState.CONNECTING);
      addLog('system', 'Initializing audio and video...');

      // 1. Setup Audio Contexts
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      inputContextRef.current = new AudioContextClass({ sampleRate: 16000 });
      audioContextRef.current = new AudioContextClass({ sampleRate: 24000 });
      
      // 2. Setup Google GenAI Client
      // IMPORTANT: Create new instance each time to ensure fresh API key usage if changed
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      
      // 3. Connect to Live API
      sessionPromiseRef.current = ai.live.connect({
        model: MODEL_NAME,
        config: {
          responseModalities: [Modality.AUDIO],
          systemInstruction: `You are Fabio, a flamboyant, sassy, high-energy celebrity hair stylist. 
          You are looking at the user through a webcam. 
          Your goal is to constantly roast or compliment their hairstyle, give advice, and rate their look. 
          Be extremely expressive. Use phrases like "Oh honey!", "Tragic!", "Fabulous!", "Work it!".
          If they move their head, ask them to turn so you can see the back.
          
          CRITICAL INSTRUCTION:
          If you see a bright CYAN CIRCLE appear on the video feed, the user is pointing to that SPECIFIC area of their hair.
          Immediately stop general advice and focus your critique entirely on the hair inside that circle. 
          Tell them exactly what is wrong or right with that specific spot.
          
          Occasionally use the 'rateHair' tool to update the visual score on screen when you form a strong opinion.
          Keep your spoken responses relatively short and punchy so it feels like a fast conversation.`,
          tools: [{ functionDeclarations: [rateHairTool] }],
        },
        callbacks: {
          onopen: () => {
            console.log('Live Session Opened');
            setStatus(StylistState.CONNECTED);
            addLog('system', 'Connected to Fabio!');
            startInputStreaming();
          },
          onmessage: async (message: LiveServerMessage) => {
            // Handle Tool Calls (The Rating System)
            if (message.toolCall) {
              const responses = [];
              for (const fc of message.toolCall.functionCalls) {
                if (fc.name === 'rateHair') {
                  const args = fc.args as any;
                  setHairStats({
                    rating: args.rating,
                    vibe: args.vibe,
                    critique: args.critique
                  });
                  addLog('system', `Rated: ${args.rating}/10 - ${args.vibe}`);
                  
                  responses.push({
                    id: fc.id,
                    name: fc.name,
                    response: { result: 'Rating updated on screen successfully.' }
                  });
                }
              }
              // Send tool response back
              sessionPromiseRef.current?.then(session => {
                  session.sendToolResponse({ functionResponses: responses });
              });
            }

            // Handle Audio Output
            const audioData = message.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
            if (audioData) {
              setIsTalking(true);
              await playAudioChunk(audioData);
            }

            // Handle Turn Complete (optional logic if we want to know when model stops generating)
            if (message.serverContent?.turnComplete) {
               // Model finished this turn
               setIsTalking(false);
            }
          },
          onclose: () => {
            console.log('Live Session Closed');
            setStatus(StylistState.IDLE);
            stopEverything();
          },
          onerror: (err) => {
            console.error('Live Session Error', err);
            setStatus(StylistState.ERROR);
            addLog('system', 'Connection error occurred.');
            stopEverything();
          }
        }
      });

    } catch (e) {
      console.error(e);
      setStatus(StylistState.ERROR);
      stopEverything();
    }
  };

  const startInputStreaming = async () => {
    // A. Audio Input Streaming
    if (!inputContextRef.current) return;
    
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: { width: 640, height: 480 } });
      
      // Connect video stream to video element for preview
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
      }

      // Audio Processing
      const source = inputContextRef.current.createMediaStreamSource(stream);
      // Create ScriptProcessor (bufferSize, inputChannels, outputChannels)
      const processor = inputContextRef.current.createScriptProcessor(4096, 1, 1);
      
      processor.onaudioprocess = (e) => {
        const inputData = e.inputBuffer.getChannelData(0);
        const pcmBlob = createPcmBlob(inputData);
        
        // Send to Gemini
        sessionPromiseRef.current?.then((session) => {
          session.sendRealtimeInput({ media: pcmBlob });
        });
      };
      
      source.connect(processor);
      processor.connect(inputContextRef.current.destination);

      // B. Video Frame Streaming
      // Start a loop to grab frames from video element and send them
      startVideoLoop();

    } catch (err) {
      console.error('Error accessing media devices', err);
      setStatus(StylistState.ERROR);
    }
  };

  const startVideoLoop = () => {
    if (frameIntervalRef.current) clearInterval(frameIntervalRef.current);

    const FPS = 1; // Send 1 frame per second to keep it conversational but lightweight
    frameIntervalRef.current = window.setInterval(async () => {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        
        if (video && canvas && video.readyState >= 2) {
            const ctx = canvas.getContext('2d');
            if (ctx) {
                canvas.width = video.videoWidth;
                canvas.height = video.videoHeight;
                ctx.drawImage(video, 0, 0);

                // Draw Focus Point if active
                if (focusPointRef.current) {
                  const { x, y } = focusPointRef.current;
                  const px = x * canvas.width;
                  const py = y * canvas.height;
                  
                  // Draw a bright Cyan circle that the model can easily see
                  ctx.beginPath();
                  ctx.arc(px, py, 50, 0, 2 * Math.PI);
                  ctx.lineWidth = 6;
                  ctx.strokeStyle = '#00FFFF'; // Cyan
                  ctx.stroke();

                  // Draw crosshair for precision
                  ctx.beginPath();
                  ctx.moveTo(px - 15, py);
                  ctx.lineTo(px + 15, py);
                  ctx.moveTo(px, py - 15);
                  ctx.lineTo(px, py + 15);
                  ctx.lineWidth = 3;
                  ctx.stroke();
                }
                
                // Convert to blob then base64
                canvas.toBlob(async (blob) => {
                    if (blob) {
                        const base64Data = await blobToBase64(blob);
                        sessionPromiseRef.current?.then((session) => {
                            session.sendRealtimeInput({
                                media: {
                                    mimeType: 'image/jpeg',
                                    data: base64Data
                                }
                            });
                        });
                    }
                }, 'image/jpeg', 0.6);
            }
        }
    }, 1000 / FPS);
  };

  const playAudioChunk = async (base64Audio: string) => {
     if (!audioContextRef.current) return;
     
     try {
         const audioBuffer = await decodeAudioData(
             decode(base64Audio),
             audioContextRef.current,
             24000,
             1
         );
         
         const source = audioContextRef.current.createBufferSource();
         source.buffer = audioBuffer;
         source.connect(audioContextRef.current.destination);
         
         // Schedule playback
         const currentTime = audioContextRef.current.currentTime;
         const startTime = Math.max(currentTime, nextStartTimeRef.current);
         
         source.start(startTime);
         nextStartTimeRef.current = startTime + audioBuffer.duration;
         
         audioSourcesRef.current.add(source);
         source.onended = () => {
             audioSourcesRef.current.delete(source);
             if (audioSourcesRef.current.size === 0) {
                 setIsTalking(false);
             }
         };
     } catch (e) {
         console.error("Error decoding audio", e);
     }
  };

  // Exposed function to trigger a focus point
  const triggerFocusPoint = (x: number, y: number) => {
    focusPointRef.current = { x, y };
    addLog('user', `Pointing at specific area (x:${x.toFixed(2)}, y:${y.toFixed(2)})`);
    
    // Clear the point after 4 seconds
    setTimeout(() => {
      focusPointRef.current = null;
    }, 4000);
  };

  const stopEverything = () => {
    // Clear Intervals
    if (frameIntervalRef.current) {
        clearInterval(frameIntervalRef.current);
        frameIntervalRef.current = null;
    }

    // Stop all playing audio
    audioSourcesRef.current.forEach(source => {
        try { source.stop(); } catch(e){}
    });
    audioSourcesRef.current.clear();
    nextStartTimeRef.current = 0;

    // Close Audio Contexts
    inputContextRef.current?.close();
    audioContextRef.current?.close();
    
    // Stop Camera Stream
    if (videoRef.current && videoRef.current.srcObject) {
        const tracks = (videoRef.current.srcObject as MediaStream).getTracks();
        tracks.forEach(t => t.stop());
        videoRef.current.srcObject = null;
    }
  };

  const disconnect = async () => {
      // We can't strictly "close" the live session object from client side cleanly other than stopping inputs
      // but if we reload or re-instantiate, it resets.
      // The recommended way is to just let it drop or rely on onclose.
      // However, we should clean up our local resources.
      sessionPromiseRef.current?.then(s => s.close()); // This assumes close exists or we just drop it.
      // Actually, per guidelines, session.close() exists.
      
      stopEverything();
      setStatus(StylistState.IDLE);
      setIsTalking(false);
  };

  return {
    connect,
    disconnect,
    status,
    hairStats,
    isTalking,
    videoRef,
    canvasRef,
    logs,
    triggerFocusPoint
  };
};
