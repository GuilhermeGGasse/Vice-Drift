import { expect, it } from "vitest";
import { parseRobots } from "../../services/ingestion/robots.js";

it.each([
  ["", "/anything", true],
  ["User-agent: *\nDisallow: /", "/anything", false],
  ["User-agent: *\nDisallow:", "/anything", true],
  ["User-agent: *\nDisallow: /private\nAllow: /private/public", "/private/public/a", true],
  ["User-agent: *\nDisallow: /private\nAllow: /private", "/private/a", true],
  ["User-agent: *\nDisallow: /*.pdf$", "/a.pdf", false],
  ["User-agent: *\nDisallow: /*.pdf$", "/a.pdf/info", true],
  ["User-agent: *\nDisallow: /*?sort=", "/a?sort=date", false],
  ["User-agent: *\nDisallow: /GTA", "/gta", true],
  ["User-agent: *\nDisallow: /caf%C3%A9", "/café", false],
  ["User-agent: *\nDisallow: /café", "/caf%C3%A9", false],
  ["User-agent: *\nDisallow: /a", "/%61", false],
  ["User-agent: *\nDisallow: /a%2Fb", "/a/b", true],
  ["User-agent: *\nDisallow: /a%2Fb", "/a%2fb", false],
  ["User-agent: OtherBot\nDisallow: /", "/anything", true],
  ["User-agent: *\nDisallow: /\nUser-agent: vicedriftbot\nAllow: /", "/anything", true],
  ["User-agent: ViceDriftBot\nDisallow: /a\nUser-agent: VICEDRIFTBOT\nDisallow: /b", "/b", false],
  ["User-agent: OtherBot\nUser-agent: ViceDriftBot\nDisallow: /a # comment", "/a", false],
])("robots case %#", (text, path, allowed) => {
  expect(parseRobots(text).allows(`https://news.example.test${path}`)).toBe(allowed);
});

it("uses the largest applicable crawl delay", () => {
  const policy = parseRobots("User-agent: ViceDriftBot\nCrawl-delay: 2\nUser-agent: ViceDriftBot\nCrawl-delay: 4");
  expect(policy.delayMs).toBe(4000);
});

it("does not treat HTML as an empty permissive robots file", () => {
  expect(() => parseRobots("<!DOCTYPE html><html>Blocked</html>")).toThrow("HTML");
});
