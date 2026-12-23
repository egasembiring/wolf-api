import { createCobaltDownloader } from "../shared/cobalt.js";

const services = [
  {
    name: "tiktok",
    description: "Resolve an authorized TikTok video through a configured Cobalt instance",
    domains: ["tiktok.com", "vt.tiktok.com", "vm.tiktok.com"]
  },
  {
    name: "tiktok-audio",
    description: "Resolve authorized TikTok audio through a configured Cobalt instance",
    domains: ["tiktok.com", "vt.tiktok.com", "vm.tiktok.com"],
    mode: "audio"
  },
  {
    name: "facebook",
    description: "Resolve an authorized Facebook video through a configured Cobalt instance",
    domains: ["facebook.com", "fb.watch"]
  },
  {
    name: "twitter",
    description: "Resolve authorized X/Twitter media through a configured Cobalt instance",
    domains: ["x.com", "twitter.com"]
  },
  {
    name: "reddit",
    description: "Resolve authorized Reddit media through a configured Cobalt instance",
    domains: ["reddit.com", "redd.it"]
  },
  {
    name: "soundcloud",
    description: "Resolve authorized SoundCloud audio through a configured Cobalt instance",
    domains: ["soundcloud.com"],
    mode: "audio"
  },
  {
    name: "pinterest",
    description: "Resolve an authorized Pinterest video through a configured Cobalt instance",
    domains: ["pinterest.com", "pin.it"]
  },
  {
    name: "vimeo",
    description: "Resolve an authorized Vimeo video through a configured Cobalt instance",
    domains: ["vimeo.com"]
  },
  {
    name: "twitch",
    description: "Resolve an authorized Twitch clip through a configured Cobalt instance",
    domains: ["twitch.tv"]
  },
  {
    name: "youtube-audio",
    description: "Resolve YouTube audio through a configured Cobalt instance",
    domains: ["youtube.com", "youtu.be"],
    mode: "audio"
  },
  {
    name: "youtube-video",
    description: "Resolve YouTube video through a configured Cobalt instance",
    domains: ["youtube.com", "youtu.be"]
  }
];

export default services.map(createCobaltDownloader);
