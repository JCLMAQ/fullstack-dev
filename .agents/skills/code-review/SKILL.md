---
name: code-review
description: Revoir un diff de ce monorepo Nx selon la demande fonctionnelle et les conventions Angular, NgRx, GraphQL, NestJS et Prisma. À utiliser pour une revue de code ou de PR.
---

# Revue de code

1. Lire AGENTS.md et CODING-STANDARDS.md. Utiliser nx-workspace pour identifier les projets et consommateurs concernés. Pour une PR comparer la base indiquée à HEAD avec git diff base...HEAD. Pour une revue locale utiliser git diff HEAD et vérifier les nouveaux fichiers via git status --short. Ne pas modifier le code pendant la revue.
2. Relire la demande et suivre chaque scénario du point d’entrée au résultat observable. Contrôler erreurs, cas vides, droits et régressions. Si la spécification manque, préciser ce qui reste à confirmer.
3. Examiner séparément l’architecture. Vérifier la durée de vie des stores, les requêtes concurrentes, les schémas de formulaire, le clavier et le focus. Suivre les contrats GraphQL jusqu’aux résolveurs NestJS et aux requêtes Prisma si concernés. Vérifier autorisations, isolation des organisations et migrations.
4. Utiliser nx-run-tasks pour les contrôles ciblés du guide. Distinguer erreurs existantes et régressions introduites. Vérifier les tests qui reproduisent les comportements à risque.
5. Présenter les problèmes par gravité avec fichier et ligne, scénario reproductible, conséquence et correction proposée. Distinguer les suggestions facultatives. En l’absence de problème signaler les limites et vérifications manquantes.
