export abstract class Events<EventMap extends { [Name in keyof EventMap]: unknown[] }> {
  #target = new EventTarget();

  protected listen<Name extends keyof EventMap & string>(name: Name, listener: (...args: EventMap[Name]) => void) {
    const notify = (event: Event) => listener(...(event as CustomEvent<EventMap[Name]>).detail);
    this.#target.addEventListener(name, notify);
    return () => this.#target.removeEventListener(name, notify);
  }

  protected emit<Name extends keyof EventMap & string>(name: Name, ...args: EventMap[Name]) {
    this.#target.dispatchEvent(new CustomEvent(name, { detail: args }));
  }
}
