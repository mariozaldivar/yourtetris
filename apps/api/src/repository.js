import { GAME_STATUS } from "@yourtetris/game-logic/protocol";
import {
  BatchWriteCommand,
  DeleteCommand,
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";

const BY_USER = "byUser";
const RANKING = "ranking";
const META = "META";
const BATCH_SIZE = 25;
const BATCH_RETRY_MS = 50;

const scoreboardKey = (sid) => ({ pk: `SB#${sid}`, sk: META });
const gameKey = (gameId) => ({ pk: `GAME#${gameId}`, sk: META });
const userKey = (userId) => `USER#${userId}`;
const idOf = (pk) => pk.slice(pk.indexOf("#") + 1);
// 13 dígitos: el orden alfabético coincide con el de fecha.
const sortable = (ms) => String(ms).padStart(13, "0");

const toScoreboard = (item) => ({
  scoreboardId: idOf(item.pk),
  name: item.name,
  ownerId: item.ownerId,
  createdAt: item.createdAt,
});
const toEntry = (item) => ({
  gameId: idOf(item.pk),
  nickname: item.nickname,
  score: item.gsi2sk,
  lines: item.lines,
  level: item.level,
  finishedAt: item.finishedAt,
});

// `false` si la condición no se cumplió.
async function conditional(promise) {
  try {
    return (await promise) ?? true;
  } catch (error) {
    if (error.name === "ConditionalCheckFailedException") return false;
    throw error;
  }
}

/**
 * Acceso a la tabla (docs/spec/06-modelo-de-datos.md).
 * @param {object} options
 * @param {import("@aws-sdk/lib-dynamodb").DynamoDBDocumentClient} options.client
 * @param {string} options.table
 */
export function createRepository({ client, table }) {
  const send = (Command, input) =>
    client.send(new Command({ TableName: table, ...input }));

  // Recorre todas las páginas de una consulta.
  async function* pages(input) {
    let ExclusiveStartKey;
    do {
      const page = await send(QueryCommand, { ...input, ExclusiveStartKey });
      yield page;
      ExclusiveStartKey = page.LastEvaluatedKey;
    } while (ExclusiveStartKey);
  }

  const count = async (input) => {
    let total = 0;
    for await (const page of pages({ ...input, Select: "COUNT" })) {
      total += page.Count;
    }
    return total;
  };

  const inRanking = (sid) => ({
    IndexName: RANKING,
    KeyConditionExpression: "gsi2pk = :sb",
    ExpressionAttributeValues: { ":sb": `SB#${sid}` },
  });
  const ofUser = (userId, prefix) => ({
    IndexName: BY_USER,
    KeyConditionExpression: "gsi1pk = :user AND begins_with(gsi1sk, :prefix)",
    ExpressionAttributeValues: {
      ":user": userKey(userId),
      ":prefix": prefix,
    },
  });

  return {
    /** Scoreboard, o `null` si no existe. */
    async getScoreboard(sid) {
      const { Item } = await send(GetCommand, { Key: scoreboardKey(sid) });
      return Item ? toScoreboard(Item) : null;
    },

    /** Mejores entradas de un scoreboard, de mayor a menor score. */
    async topEntries(sid, limit) {
      const { Items } = await send(QueryCommand, {
        ...inRanking(sid),
        ScanIndexForward: false,
        Limit: limit,
      });
      return Items.map(toEntry);
    },

    /** Posición de un score. Los empates la comparten. */
    async rankOf(sid, score) {
      const better = await count({
        ...inRanking(sid),
        KeyConditionExpression: "gsi2pk = :sb AND gsi2sk > :score",
        ExpressionAttributeValues: { ":sb": `SB#${sid}`, ":score": score },
      });
      return better + 1;
    },

    /** Número de partidas de un scoreboard. */
    countEntries: (sid) => count(inRanking(sid)),

    /** Registra una partida abierta. */
    async createGame({
      gameId,
      scoreboardId,
      seed,
      startedAt,
      expiresAt,
      userId,
    }) {
      await send(PutCommand, {
        Item: {
          ...gameKey(gameId),
          scoreboardId,
          seed,
          status: GAME_STATUS.OPEN,
          startedAt,
          expiresAt,
          ...(userId && { userId }),
        },
      });
    },

    /** Registro de una partida, o `null` si no existe. */
    async getGame(gameId) {
      const { Item } = await send(GetCommand, {
        Key: gameKey(gameId),
        ConsistentRead: true,
      });
      return Item ?? null;
    },

    /**
     * Único commit de una entrega (docs/spec/08-concurrencia-e-idempotencia.md).
     * @returns {Promise<boolean>} `false` si la partida ya no estaba abierta.
     */
    async finishGame({ gameId, game, nickname, result, finishedAt }) {
      const { scoreboardId, userId } = game;
      const { score, lines, level, ticks } = result;
      const saved = await conditional(
        send(UpdateCommand, {
          Key: gameKey(gameId),
          UpdateExpression:
            "SET #status = :finished, score = :score, #lines = :lines, #level = :level," +
            " ticks = :ticks, finishedAt = :now, nickname = :nickname," +
            " gsi2pk = :sb, gsi2sk = :score" +
            (userId ? ", gsi1pk = :user, gsi1sk = :game" : "") +
            " REMOVE expiresAt",
          ConditionExpression: "#status = :open AND expiresAt > :nowSeconds",
          // `status`, `lines` y `level` son palabras reservadas.
          ExpressionAttributeNames: {
            "#status": "status",
            "#lines": "lines",
            "#level": "level",
          },
          ExpressionAttributeValues: {
            ":finished": GAME_STATUS.FINISHED,
            ":open": GAME_STATUS.OPEN,
            ":score": score,
            ":lines": lines,
            ":level": level,
            ":ticks": ticks,
            ":now": finishedAt,
            ":nowSeconds": Math.floor(finishedAt / 1000),
            ":nickname": nickname,
            ":sb": `SB#${scoreboardId}`,
            ...(userId && {
              ":user": userKey(userId),
              ":game": `GAME#${sortable(finishedAt)}`,
            }),
          },
        }),
      );
      return Boolean(saved);
    },

    /** Scoreboards de un creador, de más reciente a más antiguo. */
    async listScoreboards(userId) {
      const found = [];
      for await (const { Items } of pages({
        ...ofUser(userId, "SB#"),
        ScanIndexForward: false,
      })) {
        found.push(...Items.map(toScoreboard));
      }
      return found;
    },

    /** Número de scoreboards de un creador. */
    countScoreboards: (userId) => count(ofUser(userId, "SB#")),

    /** Crea un scoreboard. */
    async createScoreboard({ scoreboardId, name, ownerId, createdAt }) {
      await send(PutCommand, {
        Item: {
          ...scoreboardKey(scoreboardId),
          name,
          ownerId,
          createdAt,
          gsi1pk: userKey(ownerId),
          gsi1sk: `SB#${sortable(createdAt)}`,
        },
      });
    },

    /** Renombra un scoreboard propio. `false` si no existe o es de otro. */
    async renameScoreboard({ scoreboardId, ownerId, name }) {
      const saved = await conditional(
        send(UpdateCommand, {
          Key: scoreboardKey(scoreboardId),
          UpdateExpression: "SET #name = :name",
          ConditionExpression: "ownerId = :owner",
          ExpressionAttributeNames: { "#name": "name" },
          ExpressionAttributeValues: { ":name": name, ":owner": ownerId },
        }),
      );
      return Boolean(saved);
    },

    /**
     * Borra un scoreboard: primero sus entradas y al final su registro, para que un
     * borrado interrumpido se pueda repetir.
     */
    async deleteScoreboard(sid) {
      for await (const { Items } of pages(inRanking(sid))) {
        for (let i = 0; i < Items.length; i += BATCH_SIZE) {
          let requests = Items.slice(i, i + BATCH_SIZE).map(({ pk, sk }) => ({
            DeleteRequest: { Key: { pk, sk } },
          }));
          for (let tries = 0; requests.length > 0; tries++) {
            if (tries > 0) {
              const wait = BATCH_RETRY_MS * 2 ** tries;
              await new Promise((done) => setTimeout(done, wait));
            }
            const { UnprocessedItems } = await client.send(
              new BatchWriteCommand({ RequestItems: { [table]: requests } }),
            );
            requests = UnprocessedItems?.[table] ?? [];
          }
        }
      }
      await send(DeleteCommand, { Key: scoreboardKey(sid) });
    },

    /** Quita una entrada. `false` si no pertenece a ese scoreboard. */
    async deleteEntry(sid, gameId) {
      const deleted = await conditional(
        send(DeleteCommand, {
          Key: gameKey(gameId),
          ConditionExpression: "scoreboardId = :sid",
          ExpressionAttributeValues: { ":sid": sid },
        }),
      );
      return Boolean(deleted);
    },

    /**
     * Página del historial de un usuario, de más reciente a más antigua.
     * @param {string} userId
     * @param {number} limit
     * @param {[gameId: string, finishedAt: number]} [after] Última partida ya vista.
     */
    async listGames(userId, limit, after) {
      const { Items } = await send(QueryCommand, {
        ...ofUser(userId, "GAME#"),
        ScanIndexForward: false,
        // Una de más, para saber si hay otra página.
        Limit: limit + 1,
        ...(after && {
          ExclusiveStartKey: {
            ...gameKey(after[0]),
            gsi1pk: userKey(userId),
            gsi1sk: `GAME#${sortable(after[1])}`,
          },
        }),
      });
      const games = Items.slice(0, limit).map((item) => ({
        ...toEntry(item),
        scoreboardId: item.scoreboardId,
      }));
      const last = games.at(-1);
      return {
        games,
        next: Items.length > limit ? [last.gameId, last.finishedAt] : null,
      };
    },

    /** Mejor score de un usuario, en total y por scoreboard. */
    async bestScores(userId) {
      const byScoreboard = {};
      let overall = 0;
      for await (const { Items } of pages({
        ...ofUser(userId, "GAME#"),
        ProjectionExpression: "scoreboardId, score",
      })) {
        for (const { scoreboardId, score } of Items) {
          byScoreboard[scoreboardId] = Math.max(
            byScoreboard[scoreboardId] ?? 0,
            score,
          );
          overall = Math.max(overall, score);
        }
      }
      return { overall, byScoreboard };
    },
  };
}
