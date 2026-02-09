// ===========================================
// Infrastructure - Structured Logger (Pino)
// ===========================================
// Production-ready structured logging
// ===========================================

type LogLevel = 'trace' | 'debug' | 'info' | 'warn' | 'error' | 'fatal';

interface LogContext {
  module?: string;
  action?: string;
  userId?: string;
  firmId?: string;
  correlationId?: string;
  [key: string]: unknown;
}

interface LogMessage {
  level: LogLevel;
  timestamp: string;
  message: string;
  context: LogContext;
}

class Logger {
  private context: LogContext = {};
  private minLevel: LogLevel;

  private levelPriority: Record<LogLevel, number> = {
    trace: 10,
    debug: 20,
    info: 30,
    warn: 40,
    error: 50,
    fatal: 60,
  };

  constructor(context: LogContext = {}) {
    this.context = context;
    this.minLevel = (process.env.LOG_LEVEL as LogLevel) || 'info';
  }

  /**
   * Create a child logger with additional context
   */
  child(context: LogContext): Logger {
    return new Logger({ ...this.context, ...context });
  }

  /**
   * Check if a level should be logged
   */
  private shouldLog(level: LogLevel): boolean {
    return this.levelPriority[level] >= this.levelPriority[this.minLevel];
  }

  /**
   * Format and output log
   */
  private log(level: LogLevel, messageOrContext: string | LogContext, message?: string): void {
    if (!this.shouldLog(level)) return;

    let logMessage: string;
    let additionalContext: LogContext = {};

    if (typeof messageOrContext === 'string') {
      logMessage = messageOrContext;
    } else {
      additionalContext = messageOrContext;
      logMessage = message || '';
    }

    const logEntry: LogMessage = {
      level,
      timestamp: new Date().toISOString(),
      message: logMessage,
      context: { ...this.context, ...additionalContext },
    };

    // In production, output JSON for log aggregation
    if (process.env.NODE_ENV === 'production') {
      const output = JSON.stringify(logEntry);
      if (level === 'error' || level === 'fatal') {
        console.error(output);
      } else {
        console.log(output);
      }
    } else {
      // In development, use pretty output
      const contextStr = Object.keys(logEntry.context).length > 0 
        ? ` ${JSON.stringify(logEntry.context)}` 
        : '';
      const coloredLevel = this.colorLevel(level);
      console.log(`[${logEntry.timestamp}] ${coloredLevel}: ${logMessage}${contextStr}`);
    }
  }

  /**
   * Add color to log level for development
   */
  private colorLevel(level: LogLevel): string {
    const colors: Record<LogLevel, string> = {
      trace: '\x1b[90m', // gray
      debug: '\x1b[36m', // cyan
      info: '\x1b[32m',  // green
      warn: '\x1b[33m',  // yellow
      error: '\x1b[31m', // red
      fatal: '\x1b[35m', // magenta
    };
    const reset = '\x1b[0m';
    return `${colors[level]}${level.toUpperCase()}${reset}`;
  }

  // Log level methods
  trace(context: LogContext, message: string): void;
  trace(message: string): void;
  trace(messageOrContext: string | LogContext, message?: string): void {
    this.log('trace', messageOrContext, message);
  }

  debug(context: LogContext, message: string): void;
  debug(message: string): void;
  debug(messageOrContext: string | LogContext, message?: string): void {
    this.log('debug', messageOrContext, message);
  }

  info(context: LogContext, message: string): void;
  info(message: string): void;
  info(messageOrContext: string | LogContext, message?: string): void {
    this.log('info', messageOrContext, message);
  }

  warn(context: LogContext, message: string): void;
  warn(message: string): void;
  warn(messageOrContext: string | LogContext, message?: string): void {
    this.log('warn', messageOrContext, message);
  }

  error(context: LogContext, message: string): void;
  error(message: string): void;
  error(messageOrContext: string | LogContext, message?: string): void {
    this.log('error', messageOrContext, message);
  }

  fatal(context: LogContext, message: string): void;
  fatal(message: string): void;
  fatal(messageOrContext: string | LogContext, message?: string): void {
    this.log('fatal', messageOrContext, message);
  }
}

// Export singleton instance
export const logger = new Logger();

// Export type for child loggers
export type { Logger, LogContext, LogLevel };
