import React from 'react';
import { Screen, H1, H2, T, Card } from '../ui';
import { ReviewCard } from '../ReviewCard';
import { Game } from '../games/engine';
import { AREAS } from '../theme';
import { TOPICS } from '../bank';
import { TopicRow, Nav } from '../TopicRow';

export function Topics({ nav, openGame }: { nav: Nav; openGame: (g: Game) => void }) {
  return (
    <Screen>
      <H1>Every topic</H1>
      <T mute>Untested means fewer than 2 answers so far. Strong is 80% or better.</T>
      {AREAS.map(a => (
        <Card key={a}>
          <H2>{a}</H2>
          {TOPICS.filter(t => t.area === a).map((t, i) => <TopicRow key={t.name} name={t.name} nav={nav} first={i === 0} />)}
          <ReviewCard area={a} openGame={openGame} />
        </Card>
      ))}
    </Screen>
  );
}
