import { explore, type Request } from "../engine/exploration";

self.onmessage = ({data}: MessageEvent<Request>) => {
  try {
    self.postMessage({result: explore(data)});
  } catch (error) {
    self.postMessage({error: String(error)});
  }
};
