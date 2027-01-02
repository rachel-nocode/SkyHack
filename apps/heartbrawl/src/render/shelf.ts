/** Things that arrive one at a time. Each is fetched once and stays, and one that got lost can be asked for again. */
export class Shelf<Id extends string, Thing> {
  private readonly fetch: (id: Id) => Promise<Thing>
  private readonly things = new Map<Id, Thing>()
  private readonly coming = new Map<Id, Promise<void>>()

  constructor(fetch: (id: Id) => Promise<Thing>) {
    this.fetch = fetch
  }

  /** Something that is already here. */
  get(id: Id): Thing {
    const thing = this.things.get(id)
    if (!thing) throw new Error(`The ${id} was used before anyone brought it in.`)
    return thing
  }

  /** Waits until all of these are here. */
  async bring(ids: readonly Id[]): Promise<void> {
    await Promise.all(ids.map((id) => {
      const order = this.coming.get(id) ?? this.order(id)
      this.coming.set(id, order)
      return order
    }))
  }

  private async order(id: Id): Promise<void> {
    try {
      this.things.set(id, await this.fetch(id))
    } catch (problem) {
      this.coming.delete(id)
      throw problem
    }
  }
}
