# Coding standards

Conventions for TypeScript and Effect code in this repository.

## Layers

- Do not use a `Live` suffix for layers (avoid `ApiLive`, `DatabaseLive`).
- Prefer a `Layer` suffix (for example, `ApiLayer`, `WorkshopApiLayer`, `AuthApiLayer`).

## HTTP API

- Put shared domain models and `HttpApi` definitions in `@workshop/domain` (`packages/domain`).
- Use built-in `HttpApiError` classes from `effect/http-api` (`HttpApiError.Unauthorized`, `HttpApiError.Forbidden`, `HttpApiError.BadRequest`, etc.) instead of redefining custom equivalents.
- Use `handlers.handleAll({ ... })` instead of chaining individual `handlers.handle(...)` calls in `HttpApiBuilder.group`.
- Keep exported layers and primary definitions at the top of the file; place helper functions at the bottom.

## Crypto and encoding

- Prefer Effect's built-in `effect/crypto` (`Digest`, `SecureRandom`, `Mac.timingSafeEqual`, etc.) and `effect/encoding` (`Hex`, `Base64`, etc.) modules over hand-rolled Web Crypto or byte-encoding helpers.
