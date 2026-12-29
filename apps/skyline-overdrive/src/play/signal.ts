/** Something others can listen to. Returns a function that stops listening. */
export class Signal<T = void> {
  private readonly listeners = new Set<(value: T) => void>()

  listen(listener: (value: T) => void): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  emit(value: T): void {
    for (const listener of this.listeners) listener(value)
  }
}
