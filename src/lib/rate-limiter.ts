interface SlidingWindowLimiterOptions {
  windowMs: number
  maxAttempts: number
}

export class InMemorySlidingWindowRateLimiter {
  private readonly attemptsByKey = new Map<string, number[]>()
  private readonly windowMs: number
  private readonly maxAttempts: number

  constructor(options: SlidingWindowLimiterOptions) {
    this.windowMs = options.windowMs
    this.maxAttempts = options.maxAttempts
  }

  isBlocked(key: string): boolean {
    const attempts = this.getAttemptsWithinWindow(key, Date.now())
    return attempts.length >= this.maxAttempts
  }

  recordFailure(key: string): number {
    const now = Date.now()
    const attempts = this.getAttemptsWithinWindow(key, now)
    attempts.push(now)
    this.attemptsByKey.set(key, attempts)
    return attempts.length
  }

  reset(key: string): void {
    this.attemptsByKey.delete(key)
  }

  private getAttemptsWithinWindow(key: string, now: number): number[] {
    const previousAttempts = this.attemptsByKey.get(key) ?? []
    const windowStart = now - this.windowMs
    const attempts = previousAttempts.filter((timestamp) => timestamp > windowStart)
    if (attempts.length === 0) {
      this.attemptsByKey.delete(key)
    } else {
      this.attemptsByKey.set(key, attempts)
    }
    return attempts
  }
}

export const loginFailureRateLimiter = new InMemorySlidingWindowRateLimiter({
  windowMs: 5 * 60 * 1000,
  maxAttempts: 10,
})
