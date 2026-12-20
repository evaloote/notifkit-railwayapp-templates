import { BunHttpClient, BunRuntime } from "@effect/platform-bun"
import { Config, Effect, Redacted, Schema } from "effect"
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http"

const Project = Schema.Struct({ id: Schema.String, apiKey: Schema.Redacted(Schema.String) })

const baseUrl = Config.schema(Schema.NonEmptyString, "NOTIFKIT_URL")
const adminKey = Config.schema(Schema.Redacted(Schema.NonEmptyString), "ADMIN_API_KEY")
const projectName = Config.schema(Schema.String, "PROJECT_NAME").pipe(Config.withDefault("production"))

/** Create the first project via the admin API. Usage: NOTIFKIT_URL=https://app.up.railway.app bun scripts/bootstrap.ts */
const program = Effect.gen(function* () {
  const url = yield* baseUrl
  const key = yield* adminKey
  const name = yield* projectName
  const client = (yield* HttpClient.HttpClient).pipe(HttpClient.filterStatusOk)

  const req = HttpClientRequest.post(`${url.replace(/\/$/, "")}/v1/projects`).pipe(
    HttpClientRequest.bearerToken(Redacted.value(key)),
    HttpClientRequest.bodyJsonUnsafe({ name }),
  )
  const project = yield* client.execute(req).pipe(
    Effect.flatMap(HttpClientResponse.schemaBodyJson(Project)),
  )
  yield* Effect.log(`project created: ${JSON.stringify(project)}`)
})

BunRuntime.runMain(program.pipe(Effect.provide(BunHttpClient.layer)))
