// Home Assistant's fireEvent adds detail to a plain Event.
export function nativeEvent(name: string, detail?: object): Event {
  return Object.assign(new Event(name, { bubbles: true, composed: true }), {
    detail: detail ?? {},
  });
}
