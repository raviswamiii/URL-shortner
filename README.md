# URL Shortener

A service that turns long URLs into short, shareable links and redirects visitors to the original address.

> **Status:** early development. Sections marked _TBD_ will be filled in as the project takes shape.

## Features

- Shorten a long URL into a compact code (e.g. `https://sho.rt/aB3xY9`)
- Redirect short links to their original URL
- Optional custom aliases
- Click tracking _(planned)_
- Link expiry _(planned)_

## Tech Stack

- **Runtime:** Node.js
- **Framework:** _TBD_
- **Database:** _TBD_

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) (LTS recommended)
- npm

### Installation

```bash
git clone <repository-url>
cd "URL Shortner"
npm install
```

### Configuration

Create a `.env` file in the project root (it is git-ignored):

```env
PORT=3000
BASE_URL=http://localhost:3000
DATABASE_URL=
```

### Run

```bash
npm start
```

The server starts on `http://localhost:3000` by default.

## API

| Method | Endpoint          | Description                  |
| ------ | ----------------- | ---------------------------- |
| POST   | `/api/urls`       | Create a short URL           |
| GET    | `/:code`          | Redirect to the original URL |
| GET    | `/api/urls/:code` | Get details for a short URL  |

### Example

```bash
curl -X POST http://localhost:3000/api/urls \
  -H "Content-Type: application/json" \
  -d '{"url": "https://example.com/some/very/long/path"}'
```

Response:

```json
{
  "code": "aB3xY9",
  "shortUrl": "http://localhost:3000/aB3xY9",
  "originalUrl": "https://example.com/some/very/long/path"
}
```

## Project Structure

_TBD_

## Contributing

1. Create a branch: `git checkout -b feature/my-change`
2. Commit your changes
3. Push the branch and open a pull request

## License

_TBD_
