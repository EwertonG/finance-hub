-- Login com Google: contas criadas pelo Google não têm senha, então
-- password_hash passa a aceitar NULL, e google_id guarda o identificador
-- (campo "sub") da conta Google vinculada.
ALTER TABLE "users" ALTER COLUMN "password_hash" DROP NOT NULL;
ALTER TABLE "users" ADD COLUMN "google_id" TEXT;
CREATE UNIQUE INDEX "users_google_id_key" ON "users"("google_id");