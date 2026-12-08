import type { FastifyInstance } from "fastify";
import type { Env } from "../../../config/env";
import { storedMediaExists } from "../../media/application/media-storage";
import { getMemorial } from "../application/memorial.service";

/** Public, read-only archive of the event. Aggregates only: no voter is ever listed. */
export async function memorialRoutes(app: FastifyInstance, opts: { env: Env }) {
  const load = () => getMemorial(Date.now(), { mediaExists: (url) => storedMediaExists(opts.env, url) });
  app.get("/", async (_request, reply) => {
    reply.header("Cache-Control", "public, max-age=120, stale-while-revalidate=600");
    return load();
  });

  app.get<{ Params: { id: string } }>("/projects/:id", async (request, reply) => {
    const id = Number(request.params.id);
    const memorial = await load();
    const project = Number.isInteger(id) ? memorial.projects.find((item) => item.id === id) : undefined;
    if (!project) return reply.code(404).send({ message: "Projeto não encontrado no memorial." });
    reply.header("Cache-Control", "public, max-age=120, stale-while-revalidate=600");
    return {
      project,
      photos: memorial.photos.filter((photo) => photo.submissionId === project.id),
      totalProjects: memorial.totals.projects,
    };
  });
}
