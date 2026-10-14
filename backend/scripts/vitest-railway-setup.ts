import "dotenv/config";

const url = new URL(process.env.DATABASE_URL!);
url.hostname = "127.0.0.1";
url.port = "65478";
process.env.DATABASE_URL = url.toString();
