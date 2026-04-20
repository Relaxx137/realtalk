import { useState, useEffect, useRef } from "react";
import { Mic, MicOff, AlertCircle, RefreshCw, MessageSquare, Loader2, Play, FileText, X, Upload } from "lucide-react";
import { useSpeechRecognition } from "./hooks/useSpeechRecognition";
import { generateInterviewAnswerBase } from "./services/geminiService";
import { extractTextFromPDF } from "./lib/pdfUtil";
import { AIAnswer, TranscriptSegment } from "./types";
import { motion, AnimatePresence } from "motion/react";

export default function App() {
  const [segments, setSegments] = useState<TranscriptSegment[]>([]);
  const [interimText, setInterimText] = useState("");
  const [answers, setAnswers] = useState<AIAnswer[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [jobDetails, setJobDetails] = useState("");
  const [candidateInfo, setCandidateInfo] = useState("");
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isExtractingResume, setIsExtractingResume] = useState(false);
  const [isExtractingJob, setIsExtractingJob] = useState(false);

  const pendingTextRef = useRef<string>("");
  const processTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  
  const bottomRef = useRef<HTMLDivElement>(null);
  const answersBottomRef = useRef<HTMLDivElement>(null);
  const resumeInputRef = useRef<HTMLInputElement>(null);
  const jobInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    setTargetText: React.Dispatch<React.SetStateAction<string>>,
    setLoading: React.Dispatch<React.SetStateAction<boolean>>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    setLoading(true);
    try {
      const text = await extractTextFromPDF(file);
      setTargetText(text);
    } catch (error) {
      console.error(error);
      alert(error instanceof Error ? error.message : "Failed to extract text from PDF");
    } finally {
      setLoading(false);
      // Reset input so the same file can be uploaded again if needed
      e.target.value = '';
    }
  };

  useEffect(() => {
    if (bottomRef.current) {
      bottomRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [segments, interimText]);

  useEffect(() => {
    if (answersBottomRef.current) {
      answersBottomRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [answers, isProcessing]);

  const processTranscriptBuffer = async (text: string, currentSegmentsSnapshot: TranscriptSegment[]) => {
    if (!text.trim()) return;
    
    setIsProcessing(true);
    try {
      const response = await generateInterviewAnswerBase(text, jobDetails, candidateInfo);
      if (response && response !== "NO_ANSWER_NEEDED") {
        const newAnswer: AIAnswer = {
          id: Math.random().toString(36).substr(2, 9),
          transcriptId: currentSegmentsSnapshot.length > 0 ? currentSegmentsSnapshot[currentSegmentsSnapshot.length - 1].id : "unknown",
          questionDetected: text.trim(),
          suggestion: response,
          timestamp: new Date()
        };
        setAnswers([newAnswer]);
      }
    } catch (e) {
      console.error("Gemini Generation Error:", e);
    } finally {
      setIsProcessing(false);
    }
  };

  const { isListening, error, toggleListening } = useSpeechRecognition({
    onInterimTranscript: (text) => setInterimText(text),
    onFinalTranscript: (text) => {
      setInterimText("");
      const segment: TranscriptSegment = {
        id: Math.random().toString(36).substr(2, 9),
        text: text.trim(),
        isFinal: true,
        timestamp: new Date()
      };
      setSegments(prev => [...prev, segment]);
      
      // Buffer mechanism: keep grabbing final segments until the interviewer pauses
      pendingTextRef.current = pendingTextRef.current + " " + text.trim();
      
      if (processTimeoutRef.current) {
        clearTimeout(processTimeoutRef.current);
      }
      
      // If interviewer pauses for 1.2 seconds, evaluate the buffered text for a question
      processTimeoutRef.current = setTimeout(() => {
        const textToProcess = pendingTextRef.current;
        pendingTextRef.current = ""; // clear buffer
        
        // We capture current state of segments inside the closure if needed, but easier to just use text
        setSegments(currentSegments => {
            processTranscriptBuffer(textToProcess, currentSegments);
            return currentSegments;
        });
      }, 1200);
    }
  });

  return (
    <div className="flex h-screen w-full bg-[#0A0A0A] text-gray-200 flex-col md:flex-row overflow-hidden font-sans">
      
      {/* Transcript Panel (Left) */}
      <div className="w-full md:w-5/12 bg-[#0F0F0F] text-gray-200 flex flex-col h-1/2 md:h-full border-r border-white/10 z-10 relative">
        <div className="flex-none p-6 pb-2">
          <div className="flex flex-col mb-4">
             <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-blue-500">Live Transcript</span>
                <button
                   onClick={toggleListening}
                   className={`px-3 py-1 rounded text-[10px] uppercase tracking-widest flex items-center space-x-2 transition-colors ${isListening ? 'bg-red-900/40 text-red-400 border border-red-500/20' : 'bg-white/5 text-gray-400 border border-white/10 hover:text-white'}`}
                >
                  {isListening ? (
                    <>
                      <span className="relative flex h-2 w-2 mr-1">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500"></span>
                      </span>
                      <span>Stop Listening</span>
                    </>
                  ) : (
                    <>
                      <Play size={12} />
                      <span>Start Listening</span>
                    </>
                  )}
                </button>
             </div>
             <div className="mt-2 h-1 w-12 bg-blue-500"></div>
          </div>
          {error && (
            <div className="bg-red-500/10 border border-red-500/20 text-red-400 p-3 rounded-lg text-sm flex items-center space-x-2 mb-4">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-6 pt-0 font-mono text-sm leading-relaxed space-y-4 pb-24">
          {!isListening && segments.length === 0 && (
            <div className="text-gray-500 mt-12 flex flex-col items-center text-center space-y-4">
               <div className="p-4 bg-gray-800 rounded-full text-gray-400">
                  <MicOff size={32} />
               </div>
               <p>Microphone is off.<br/>Click "Start Listening" when the interview begins.</p>
            </div>
          )}
          
          {segments.map((segment) => (
            <div key={segment.id} className="space-y-1">
              <span className="text-[11px] font-mono text-gray-500">
                [{segment.timestamp.toLocaleTimeString([], { hour12: false, hour: '2-digit', minute:'2-digit', second:'2-digit' })}]
              </span>
              <p className="text-sm leading-relaxed text-gray-300">
                {segment.text}
              </p>
            </div>
          ))}
          
          {interimText && (
            <div className="space-y-1 relative border-l-2 border-blue-500/50 pl-4 bg-blue-500/5 py-3 rounded-r-lg">
               <span className="text-[11px] font-mono text-blue-400 font-bold tracking-widest">CURRENTLY SPEAKING</span>
               <p className="text-sm font-medium leading-relaxed text-white">{interimText}</p>
               <div className="absolute right-4 top-1/2 -translate-y-1/2 flex gap-1">
                  <div className="w-1 h-3 bg-blue-500 animate-pulse"></div>
                  <div className="w-1 h-5 bg-blue-500 animate-pulse delay-75"></div>
                  <div className="w-1 h-2 bg-blue-500 animate-pulse delay-150"></div>
               </div>
            </div>
          )}
          <div ref={bottomRef} className="h-4 w-full" />
        </div>
        
        {/* Subtle gradient overlay at bottom of transcript to blur raw text slightly */}
        <div className="absolute bottom-0 left-0 right-0 h-16 bg-gradient-to-t from-[#0F0F0F] to-transparent pointer-events-none" />
      </div>

      {/* Output Panel (Right) */}
      <div className="w-full md:w-7/12 bg-[#0A0A0A] flex flex-col h-1/2 md:h-full relative overflow-hidden">
        
        <div className="flex-none p-8 pb-4 relative z-10">
          <div className="flex items-center justify-between mb-2">
            <div>
              <h2 className="text-2xl font-light text-white tracking-tight">Suggested Answers</h2>
              <p className="text-sm text-gray-500 mt-1 italic">Real-time analysis active</p>
            </div>
            <div className="flex gap-2">
               <button 
                 onClick={() => setIsSettingsOpen(true)}
                 className="px-3 py-1 bg-white/5 border border-white/10 rounded-full text-[10px] text-gray-300 hover:text-white hover:bg-white/10 uppercase tracking-widest flex items-center gap-1 transition-colors"
               >
                 <FileText size={12} />
                 <span>Context Setup</span>
               </button>
               <span className="px-3 py-1 bg-white/5 border border-white/10 rounded-full text-[10px] text-gray-400 uppercase tracking-widest flex items-center justify-center">Listening</span>
               <span className="px-3 py-1 bg-blue-500/20 border border-blue-500/30 rounded-full text-[10px] text-blue-400 uppercase tracking-widest flex items-center justify-center">Live</span>
            </div>
          </div>
        </div>

        <div className="flex-1 p-8 relative z-10 flex flex-col justify-center">
          <AnimatePresence mode="popLayout">
            {answers.length > 0 && answers[0] && (
              <motion.div 
                 initial={{ opacity: 0, y: 20, scale: 0.95 }}
                 animate={{ opacity: 1, y: 0, scale: 1 }}
                 exit={{ opacity: 0, y: -20, scale: 0.95 }}
                 transition={{ duration: 0.3 }}
                 className="bg-[#141414] border border-white/5 rounded-2xl p-6 shadow-2xl max-w-3xl mx-auto w-full flex-none"
                 key={answers[0].id}
              >
                <div className="text-[10px] uppercase tracking-widest text-blue-400 mb-3 flex items-center space-x-2">
                   <span>Question Detected</span>
                   <span className="text-gray-600">•</span>
                   <span className="text-gray-500 font-mono normal-case">[{answers[0].timestamp.toLocaleTimeString()}]</span>
                </div>
                <div className="text-gray-400 font-medium text-lg leading-snug mb-5 pb-5 border-b border-white/10 italic">
                  "{answers[0].questionDetected}"
                </div>
                
                <div className={`text-white text-xl md:text-2xl leading-relaxed font-medium bg-[#0A0A0A] p-6 rounded-xl border border-white/5 shadow-inner transition-opacity duration-300 ${isProcessing ? 'opacity-50' : 'opacity-100'}`}>
                  {answers[0].suggestion.replace(/^["']|["']$/g, '')}
                </div>
              </motion.div>
            )}
            
            {isProcessing && (
              <motion.div 
                 initial={{ opacity: 0, y: 10 }}
                 animate={{ opacity: 1, y: 0 }}
                 exit={{ opacity: 0, scale: 0.9 }}
                 className="mt-6 flex items-center space-x-3 text-blue-400 p-4 max-w-3xl mx-auto w-full rounded-xl border border-white/5 bg-[#141414]/50 flex-none"
                 key="processing"
              >
                <div className="flex gap-1">
                  <div className="w-1.5 h-1.5 bg-blue-500 animate-pulse rounded-full"></div>
                  <div className="w-1.5 h-1.5 bg-blue-500 animate-pulse delay-75 rounded-full"></div>
                  <div className="w-1.5 h-1.5 bg-blue-500 animate-pulse delay-150 rounded-full"></div>
                </div>
                <span className="text-sm font-medium">Analyzing real-time audio...</span>
              </motion.div>
            )}

            {answers.length === 0 && !isProcessing && (
              <motion.div 
                 initial={{ opacity: 0 }}
                 animate={{ opacity: 1 }}
                 exit={{ opacity: 0 }}
                 className="flex flex-col items-center justify-center h-full text-center max-w-sm mx-auto opacity-60 w-full flex-none"
                 key="empty"
              >
                 <div className="w-12 h-12 border border-white/10 rounded-full flex items-center justify-center mb-6 bg-white/5 text-gray-500">
                   <MessageSquare size={20} />
                 </div>
                 <h3 className="text-sm font-medium text-white tracking-tight mb-2">Awaiting Input</h3>
                 <p className="text-gray-500 text-xs leading-relaxed max-w-[250px]">
                   Start listening on the left. The latest suggested answer will appear here automatically.
                 </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Settings Modal (Overlay) */}
      <AnimatePresence>
        {isSettingsOpen && (
          <motion.div 
            initial={{ opacity: 0 }} 
            animate={{ opacity: 1 }} 
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          >
            <motion.div 
              initial={{ scale: 0.95, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 10 }}
              className="bg-[#0F0F0F] border border-white/10 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            >
              <div className="flex items-center justify-between p-6 border-b border-white/10">
                <h3 className="text-lg font-medium text-white flex items-center gap-2">
                  <FileText size={18} className="text-blue-500" />
                  Interview Context Setup
                </h3>
                <button 
                  onClick={() => setIsSettingsOpen(false)}
                  className="text-gray-500 hover:text-white transition-colors"
                >
                  <X size={20} />
                </button>
              </div>
              
              <div className="p-6 overflow-y-auto space-y-6 flex-1 text-sm">
                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <label className="text-xs uppercase tracking-widest text-gray-400 font-bold">Your Background / Resume</label>
                    <button 
                      onClick={() => resumeInputRef.current?.click()}
                      className="text-xs flex items-center gap-1 text-blue-400 hover:text-blue-300 transition-colors"
                      disabled={isExtractingResume}
                    >
                      {isExtractingResume ? <Loader2 size={12} className="animate-spin" /> : <Upload size={12} />}
                      <span>{isExtractingResume ? "Extracting..." : "Upload PDF"}</span>
                    </button>
                    <input 
                      type="file" 
                      accept=".pdf" 
                      className="hidden" 
                      ref={resumeInputRef}
                      onChange={(e) => handleFileUpload(e, setCandidateInfo, setIsExtractingResume)}
                    />
                  </div>
                  <p className="text-gray-500 text-xs mb-2">Paste relevant details about your experience, skills, and past projects so the AI can tailor responses to your specific background.</p>
                  <textarea 
                    value={candidateInfo}
                    onChange={(e) => setCandidateInfo(e.target.value)}
                    placeholder="E.g., I have 5 years of experience in React and Node.js. In my last role, I built a microservices architecture..."
                    className="w-full h-32 bg-[#1A1A1A] border border-white/5 rounded-lg p-3 text-gray-200 focus:outline-none focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/50 resize-y transition-all"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <label className="text-xs uppercase tracking-widest text-gray-400 font-bold">Job Description</label>
                    <button 
                      onClick={() => jobInputRef.current?.click()}
                      className="text-xs flex items-center gap-1 text-blue-400 hover:text-blue-300 transition-colors"
                      disabled={isExtractingJob}
                    >
                      {isExtractingJob ? <Loader2 size={12} className="animate-spin" /> : <Upload size={12} />}
                      <span>{isExtractingJob ? "Extracting..." : "Upload PDF"}</span>
                    </button>
                    <input 
                      type="file" 
                      accept=".pdf" 
                      className="hidden" 
                      ref={jobInputRef}
                      onChange={(e) => handleFileUpload(e, setJobDetails, setIsExtractingJob)}
                    />
                  </div>
                  <p className="text-gray-500 text-xs mb-2">Paste the job details to help the AI align your expertise with the role requirements.</p>
                  <textarea 
                    value={jobDetails}
                    onChange={(e) => setJobDetails(e.target.value)}
                    placeholder="E.g., Senior Full Stack Engineer. Requirements: TypeScript, AWS, system design..."
                    className="w-full h-32 bg-[#1A1A1A] border border-white/5 rounded-lg p-3 text-gray-200 focus:outline-none focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/50 resize-y transition-all"
                  />
                </div>
              </div>

              <div className="p-6 bg-[#141414] border-t border-white/10 flex justify-end">
                <button 
                  onClick={() => setIsSettingsOpen(false)}
                  className="px-6 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-sm font-medium transition-colors"
                >
                  Save Context
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

    </div>
  );
}
