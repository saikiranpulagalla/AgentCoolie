import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Send, Paperclip, Bot } from "lucide-react";
import { cn } from "@/lib/utils";
import { Mic, X } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import useMicrophone from "@/hooks/use-microphone";
import type { ChatMessage } from "@shared/schema";

type Attachment = { name: string; mime: string; url: string };
const MAX_ATTACHMENT_COUNT = 4;
const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

interface ChatInputProps {
  onSend: (message: string) => void;
  disabled?: boolean;
}

export function ChatInput({ onSend, disabled }: ChatInputProps) {
  const [message, setMessage] = useState("");
  const [isFocused, setIsFocused] = useState(false);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // speech recognition
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<any>(null);
  const recordingTranscriptRef = useRef("");

  // microphone hook for recording & permission
  const { canRecord, permission: permissionState, isRecording, recordingMs, error: recordError, startRecording, stopRecording, requestPermission } = useMicrophone({
    onRecordingReady: (att) => {
      const transcript = recordingTranscriptRef.current.trim();
      if (transcript) {
        setMessage((current) => (current.trim() ? `${current.trim()} ${transcript}` : transcript));
        recordingTranscriptRef.current = "";
        return;
      }
      setAttachments((current) => current.length >= MAX_ATTACHMENT_COUNT ? current : [...current, att]);
    },
  });
  const { toast } = useToast();

  useEffect(() => {
    // setup Web Speech API if available
    const SpeechRecognition = (window as any).webkitSpeechRecognition || (window as any).SpeechRecognition;
    if (!SpeechRecognition) return;
    try {
      const r = new SpeechRecognition();
      r.continuous = true;
      r.interimResults = true;
      r.lang = 'en-IN';
      r.onresult = (ev: any) => {
        let finalText = "";
        let interimText = "";
        for (let i = ev.resultIndex || 0; i < ev.results.length; i += 1) {
          const text = ev.results?.[i]?.[0]?.transcript || "";
          if (ev.results?.[i]?.isFinal) finalText += ` ${text}`;
          else interimText += ` ${text}`;
        }
        if (finalText.trim()) {
          recordingTranscriptRef.current = `${recordingTranscriptRef.current} ${finalText}`.trim();
        } else if (interimText.trim() && isRecording) {
          recordingTranscriptRef.current = interimText.trim();
        }
      };
      r.onend = () => setListening(false);
      recognitionRef.current = r;
      return () => {
        try { r.abort(); } catch {}
        r.onresult = null;
        r.onend = null;
        if (recognitionRef.current === r) recognitionRef.current = null;
      };
    } catch (e) {
      console.warn('SpeechRecognition init failed', e);
    }
  }, []);

  useEffect(() => {
    // run diagnostics (log only)
    if (!import.meta.env.DEV) return;
    console.debug('=== MICROPHONE DIAGNOSTICS ===');
    console.debug('Protocol:', location.protocol);
    console.debug('Hostname:', location.hostname);
    console.debug('MediaDevices available:', !!navigator.mediaDevices);
    console.debug('getUserMedia available:', !!navigator.mediaDevices?.getUserMedia);
    console.debug('MediaRecorder available:', typeof (window as any).MediaRecorder !== 'undefined');
    console.debug('Microphone permission state:', permissionState);
  }, [permissionState]);

  const startListening = () => {
    const r = recognitionRef.current;
    if (!r) return;
    try {
      r.start();
      setListening(true);
    } catch (e) {
      console.warn('Speech start failed', e);
    }
  };

  const stopListening = () => {
    const r = recognitionRef.current;
    if (!r) return;
    try {
      r.stop();
      setListening(false);
    } catch (e) {
      console.warn('Speech stop failed', e);
    }
  };

  // recording handled via useMicrophone hook
  const handleRecordClick = async () => {
    if (isRecording) {
      stopListening();
      stopRecording();
      return;
    }

    recordingTranscriptRef.current = "";
    startListening();
    await startRecording();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!disabled) {
      const payload: any = { message: message.trim(), attachments };
      if (message.trim() || attachments.length > 0) {
        onSend(JSON.stringify(payload));
        setMessage("");
        setAttachments([]);
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  const onFilesPicked = async (files?: FileList | null) => {
    if (!files || files.length === 0) return;
    const remainingSlots = Math.max(0, MAX_ATTACHMENT_COUNT - attachments.length);
    if (!remainingSlots) {
      toast({ title: 'Attachment limit reached', description: `You can attach up to ${MAX_ATTACHMENT_COUNT} files.`, variant: 'destructive' });
      return;
    }
    const candidates = Array.from(files);
    const oversized = candidates.find((file) => file.size > MAX_ATTACHMENT_BYTES);
    if (oversized) {
      toast({ title: 'File too large', description: `${oversized.name} exceeds the 10 MB upload limit.`, variant: 'destructive' });
      return;
    }
    const allowed = candidates.filter((f) => {
      return f.type.startsWith('image/') || f.type === 'application/pdf';
    }).slice(0, remainingSlots);
    if (allowed.length !== candidates.length) {
      toast({ title: 'Some files were skipped', description: 'Use PNG, JPEG, WebP, GIF, or PDF files within the attachment limit.' });
    }
    const readPromises = allowed.map((f) => {
      return new Promise<Attachment>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          resolve({ name: f.name, mime: f.type, url: String(reader.result) });
        };
        reader.onerror = reject;
        reader.readAsDataURL(f);
      });
    });
    try {
      const items = await Promise.all(readPromises);
      setAttachments((s) => [...s, ...items]);
    } catch (e) {
      console.warn('Failed to read files', e);
    }
  };

  const triggerFilePicker = () => fileInputRef.current?.click();

  return (
    <form onSubmit={handleSubmit} className="border-t bg-card/95 backdrop-blur-xl p-4 sm:p-6 relative z-10 shadow-lg">
      <div className="absolute inset-0 bg-gradient-to-t from-primary/5 to-transparent pointer-events-none" />
      
      <div className={cn(
        "flex gap-3 items-end w-full max-w-4xl mx-auto relative transition-all duration-300",
        isFocused && "scale-[1.01]"
      )}>
        <input 
      ref={fileInputRef} 
      type="file" 
      accept="image/*,application/pdf" 
      multiple 
      className="hidden" 
      onChange={(e) => onFilesPicked(e.target.files)} 
    />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="shrink-0 h-12 w-12 rounded-xl hover:bg-primary/10 hover:text-primary transition-all duration-300"
          data-testid="button-attach"
          onClick={triggerFilePicker}
        >
          <Paperclip className="h-5 w-5" />
        </Button>
        
        <div className="flex-1 relative">
          <Textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            onKeyDown={handleKeyDown}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            placeholder="Type your message..."
            className={cn(
              "min-h-[52px] max-h-32 resize-none rounded-2xl transition-all duration-300 pr-12 bg-background/80 backdrop-blur-sm",
              isFocused && "ring-2 ring-primary/50 shadow-lg shadow-primary/10"
            )}
            disabled={disabled}
            data-testid="input-message"
          />
          {message.length > 0 && (
            <div className="absolute bottom-3 right-3 text-xs text-muted-foreground animate-in fade-in duration-200">
              {message.length} chars
            </div>
          )}
        </div>
        <div className="flex flex-col items-start gap-2 absolute left-16 bottom-12 z-20">
          {attachments.map((a, i) => (
            <div key={i} className="flex items-center gap-2 bg-card/80 border p-2 rounded-md">
              {a.mime.startsWith('image/') ? (
                <img src={a.url} className="h-10 w-10 object-cover rounded-md" alt={a.name} />
              ) : a.mime.startsWith('audio/') ? (
                <div className="h-10 w-10 flex items-center justify-center bg-muted rounded-md text-xs">Audio</div>
              ) : (
                <div className="h-10 w-10 flex items-center justify-center bg-muted rounded-md text-xs">PDF</div>
              )}
              <div className="text-xs max-w-[200px] truncate">{a.name}</div>
              <button type="button" className="p-1 ml-2 text-muted-foreground" onClick={() => setAttachments((s) => s.filter((_, idx) => idx !== i))}>
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="icon"
              variant={isRecording ? "destructive" : "ghost"}
              onClick={handleRecordClick}
              className="shrink-0 h-12 w-12 rounded-xl transition-all duration-300"
              title={isRecording ? "Stop recording" : "Record voice"}
              data-testid="button-record"
              disabled={!canRecord || permissionState === 'denied'}
            >
              <Mic className={`h-5 w-5 ${isRecording ? 'animate-pulse' : ''}`} />
            </Button>          <Button
            type="submit"
            size="icon"
            disabled={!(message.trim() || attachments.length > 0) || disabled}
            className={cn(
              "shrink-0 h-12 w-12 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 hover:shadow-lg hover:shadow-primary/30 transition-all duration-300",
              (message.trim() || attachments.length > 0) && !disabled ? "scale-100 hover:scale-110" : "scale-95 opacity-50"
            )}
            data-testid="button-send"
          >
            {disabled ? (
              <Bot className="h-5 w-5 animate-pulse" />
            ) : (
              <Send className="h-5 w-5" />
            )}
          </Button>
        </div>
      </div>
      
      <div className="flex items-center justify-center gap-2 mt-3 text-xs text-muted-foreground">
        {isRecording ? (
          <>
            <span className="h-2 w-2 rounded-full bg-red-500 animate-ping" />
            <span>Recording... {(Math.floor(recordingMs / 1000)).toString().padStart(1, '0')}s - click mic to stop</span>
          </>
        ) : (
          <>
            <Bot className="h-3 w-3" />
            <span>Press Enter to send, Shift+Enter for new line - attach images, PDFs up to 25 readable pages, or record audio</span>
          </>
        )}
      </div>
      {recordError && (
        <div className="mt-2 text-center text-xs text-destructive/80">
          {recordError}
          {permissionState === 'denied' && (
            <div className="mt-1">
              <Button
                size="sm"
                variant="outline"
                onClick={requestPermission}
                className="text-xs h-6 px-2"
              >
                Request Permission Again
              </Button>
            </div>
          )}
        </div>
      )}
    </form>
  );
}
