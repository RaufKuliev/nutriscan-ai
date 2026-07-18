-- CreateEnum
CREATE TYPE "meal_entry_source" AS ENUM ('PHOTO', 'MANUAL', 'BARCODE', 'FAVORITE');

-- CreateTable
CREATE TABLE "meal_entries" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "user_id" UUID NOT NULL,
    "source" "meal_entry_source" NOT NULL,
    "photo_object_key" TEXT,
    "logged_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "meal_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "meal_food_items" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "meal_entry_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "weight_grams" DOUBLE PRECISION NOT NULL,
    "calories" DOUBLE PRECISION NOT NULL,
    "protein_grams" DOUBLE PRECISION NOT NULL,
    "fat_grams" DOUBLE PRECISION NOT NULL,
    "carb_grams" DOUBLE PRECISION NOT NULL,
    "ai_suggestion" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "meal_food_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "meal_entries_user_id_logged_at_idx" ON "meal_entries"("user_id", "logged_at");

-- CreateIndex
CREATE INDEX "meal_food_items_meal_entry_id_idx" ON "meal_food_items"("meal_entry_id");

-- AddForeignKey
ALTER TABLE "meal_entries" ADD CONSTRAINT "meal_entries_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meal_food_items" ADD CONSTRAINT "meal_food_items_meal_entry_id_fkey" FOREIGN KEY ("meal_entry_id") REFERENCES "meal_entries"("id") ON DELETE CASCADE ON UPDATE CASCADE;
