/*
 * ============================================
 * SANDBOXELS - UNIVERSAL GRAVITY V6
 * ============================================
 *
 * Gravité mutuelle basée sur la densité.
 *
 * IMPORTANT :
 * - Ne remplace PAS les behaviors de Sandboxels.
 * - Ne modifie PAS directement pixelMap pour déplacer les pixels.
 * - Utilise tryMove(), l'API prévue par Sandboxels.
 * - Fonctionne avec les éléments existants.
 *
 * Compatible avec l'API moderne de Sandboxels.
 * ============================================
 */

(() => {
    "use strict";

    // ==========================================
    // CONFIGURATION
    // ==========================================

    const GRAVITY = 0.018;

    // Distance maximale d'influence
    const GRAVITY_RADIUS = 18;

    // Nombre maximum de voisins examinés
    const MAX_NEIGHBORS = 20;

    // Vitesse maximale
    const MAX_VELOCITY = 2.5;

    // Frottement
    const FRICTION = 0.96;

    // Force minimale nécessaire pour bouger
    const MIN_FORCE = 0.08;

    // Toutes les X frames
    const UPDATE_RATE = 2;


    // ==========================================
    // MASSE
    // ==========================================

    function getMass(pixel) {

        if (!pixel) {
            return 1;
        }

        const element = elements[pixel.element];

        if (!element) {
            return 1;
        }

        let density = element.density;

        if (
            typeof density !== "number" ||
            !Number.isFinite(density)
        ) {
            density = 1;
        }

        // On évite les valeurs extrêmes
        density = Math.max(0.1, density);
        density = Math.min(10000, density);

        /*
         * On compresse les densités très élevées.
         *
         * Cela évite que le fer, le plomb, etc.
         * deviennent beaucoup trop puissants.
         */
        return Math.sqrt(density);
    }


    // ==========================================
    // DISTANCE
    // ==========================================

    function distanceSquared(x1, y1, x2, y2) {

        const dx = x2 - x1;
        const dy = y2 - y1;

        return dx * dx + dy * dy;
    }


    // ==========================================
    // LIMITATION DE VITESSE
    // ==========================================

    function limitVelocity(pixel) {

        if (pixel.gvX === undefined) {
            pixel.gvX = 0;
        }

        if (pixel.gvY === undefined) {
            pixel.gvY = 0;
        }

        pixel.gvX = Math.max(
            -MAX_VELOCITY,
            Math.min(MAX_VELOCITY, pixel.gvX)
        );

        pixel.gvY = Math.max(
            -MAX_VELOCITY,
            Math.min(MAX_VELOCITY, pixel.gvY)
        );
    }


    // ==========================================
    // RECHERCHE DES VOISINS
    // ==========================================

    function findNeighbors(pixel) {

        const neighbors = [];

        const radius = GRAVITY_RADIUS;

        const minX = Math.max(
            0,
            pixel.x - radius
        );

        const maxX = Math.min(
            width - 1,
            pixel.x + radius
        );

        const minY = Math.max(
            0,
            pixel.y - radius
        );

        const maxY = Math.min(
            height - 1,
            pixel.y + radius
        );


        for (
            let x = minX;
            x <= maxX;
            x++
        ) {

            for (
                let y = minY;
                y <= maxY;
                y++
            ) {

                if (
                    x === pixel.x &&
                    y === pixel.y
                ) {
                    continue;
                }

                const other = getPixel(x, y);

                if (!other) {
                    continue;
                }

                const dist2 = distanceSquared(
                    pixel.x,
                    pixel.y,
                    other.x,
                    other.y
                );

                if (
                    dist2 <= 0 ||
                    dist2 > radius * radius
                ) {
                    continue;
                }

                neighbors.push({
                    pixel: other,
                    distanceSquared: dist2
                });
            }
        }


        // Les plus proches sont prioritaires
        neighbors.sort(
            (a, b) =>
                a.distanceSquared -
                b.distanceSquared
        );


        if (
            neighbors.length >
            MAX_NEIGHBORS
        ) {

            neighbors.length =
                MAX_NEIGHBORS;
        }


        return neighbors;
    }


    // ==========================================
    // CALCUL DE LA GRAVITÉ
    // ==========================================

    function calculateGravity(pixel) {

        let forceX = 0;
        let forceY = 0;

        const neighbors =
            findNeighbors(pixel);


        for (
            let i = 0;
            i < neighbors.length;
            i++
        ) {

            const other =
                neighbors[i].pixel;

            const distance2 =
                neighbors[i].distanceSquared;

            const dx =
                other.x - pixel.x;

            const dy =
                other.y - pixel.y;

            const distance =
                Math.sqrt(distance2);

            if (distance <= 0) {
                continue;
            }


            const otherMass =
                getMass(other);


            /*
             * Formule simplifiée :
             *
             * F = G × M / r²
             *
             * On utilise la masse de l'autre
             * objet pour calculer l'accélération.
             */

            let force =
                GRAVITY *
                otherMass /
                distance2;


            // Protection anti-explosion
            force = Math.min(
                force,
                0.25
            );


            forceX +=
                (dx / distance) *
                force;

            forceY +=
                (dy / distance) *
                force;
        }


        return {
            x: forceX,
            y: forceY
        };
    }


    // ==========================================
    // DÉPLACEMENT
    // ==========================================

    function applyMovement(pixel) {

        if (!pixel) {
            return;
        }


        // Initialisation
        if (typeof pixel.gvX !== "number") {
            pixel.gvX = 0;
        }

        if (typeof pixel.gvY !== "number") {
            pixel.gvY = 0;
        }


        const gravity =
            calculateGravity(pixel);


        // Accélération
        pixel.gvX += gravity.x;
        pixel.gvY += gravity.y;


        // Frottement
        pixel.gvX *= FRICTION;
        pixel.gvY *= FRICTION;


        // Limitation
        limitVelocity(pixel);


        /*
         * Si la force est trop faible,
         * on ne tente pas de déplacement.
         */

        if (
            Math.abs(pixel.gvX) < MIN_FORCE &&
            Math.abs(pixel.gvY) < MIN_FORCE
        ) {
            return;
        }


        /*
         * On transforme la vitesse en déplacement
         * d'un pixel maximum par mise à jour.
         *
         * Cela est volontaire :
         * tryMove() doit gérer les collisions.
         */

        let dx = 0;
        let dy = 0;


        if (
            Math.abs(pixel.gvX) >=
            Math.abs(pixel.gvY)
        ) {

            if (
                Math.abs(pixel.gvX) >=
                MIN_FORCE
            ) {
                dx =
                    pixel.gvX > 0
                        ? 1
                        : -1;
            }

            if (
                Math.abs(pixel.gvY) >
                0.7
            ) {
                dy =
                    pixel.gvY > 0
                        ? 1
                        : -1;
            }

        } else {

            if (
                Math.abs(pixel.gvY) >=
                MIN_FORCE
            ) {
                dy =
                    pixel.gvY > 0
                        ? 1
                        : -1;
            }

            if (
                Math.abs(pixel.gvX) >
                0.7
            ) {
                dx =
                    pixel.gvX > 0
                        ? 1
                        : -1;
            }
        }


        if (dx === 0 && dy === 0) {
            return;
        }


        /*
         * IMPORTANT :
         *
         * On utilise tryMove().
         * On ne touche jamais directement
         * à pixelMap.
         */

        const moved = tryMove(
            pixel,
            pixel.x + dx,
            pixel.y + dy
        );


        if (!moved) {

            /*
             * Collision :
             * on réduit la vitesse.
             */

            pixel.gvX *= 0.45;
            pixel.gvY *= 0.45;
        }
    }


    // ==========================================
    // BOUCLE PRINCIPALE
    // ==========================================

    let gravityTick = 0;


    runEveryTick(() => {

        gravityTick++;


        if (
            gravityTick %
            UPDATE_RATE !== 0
        ) {
            return;
        }


        /*
         * currentPixels est la liste des pixels
         * actuellement présents dans Sandboxels.
         *
         * On utilise pixelMap pour les trouver,
         * mais on laisse tryMove() effectuer
         * les déplacements.
         */

        if (!Array.isArray(pixelMap)) {
            return;
        }


        for (
            let x = 0;
            x < pixelMap.length;
            x++
        ) {

            const column =
                pixelMap[x];

            if (!column) {
                continue;
            }


            for (
                let y = 0;
                y < column.length;
                y++
            ) {

                const pixel =
                    column[y];


                if (!pixel) {
                    continue;
                }


                /*
                 * Certains éléments spéciaux
                 * peuvent être ignorés.
                 */

                if (
                    pixel.skip === true
                ) {
                    continue;
                }


                applyMovement(pixel);
            }
        }

    });


    // ==========================================
    // MESSAGE DE CHARGEMENT
    // ==========================================

    console.log(
        "[Gravity V6] Universal Gravity chargé."
    );

    console.log(
        "[Gravity V6] Sandboxels Gravity System actif."
    );

})();
