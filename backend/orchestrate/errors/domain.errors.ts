export class OutOfDomainError extends Error {
  constructor(
    message =
      "ViceDrift only supports GTA 6 and GTA 6 content-creation requests."
  ) {
    super(message);

    this.name = "OutOfDomainError";
  }
}

export class AmbiguousDomainError extends Error {
  constructor(
    message =
      "The request does not contain enough context to determine its connection to GTA 6 or GTA 6 content creation."
  ) {
    super(message);

    this.name = "AmbiguousDomainError";
  }
}