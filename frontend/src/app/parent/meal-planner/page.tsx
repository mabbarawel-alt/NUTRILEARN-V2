'use client';

import React, { useState } from 'react';
import { ChevronRight, Lightbulb, Sprout, X } from 'lucide-react';
import { MobileShell } from '@/components/MobileShell';
import { LOCAL_SUPERFOODS, SEED_WEEKLY_MEALS } from '@/lib/seedData';
import { MealItem } from '@/lib/types';

const DAYS = ['Monday', 'Tuesday'];

export default function ParentMealPlannerPage() {
  const [day, setDay] = useState('Monday');
  const [selectedMeal, setSelectedMeal] = useState<MealItem | null>(null);

  const meals = SEED_WEEKLY_MEALS[day] || SEED_WEEKLY_MEALS.Monday;
  const totalCost = meals.reduce((s, m) => s + m.costPhp, 0);

  return (
    <MobileShell role="parent">
      <div>
        <h1 className="page-title">Weekly meal plan</h1>
        <p className="page-subtitle">Affordable meals with local Filipino ingredients.</p>

        <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
          <span className="badge badge-neutral">Children 6–23 months</span>
          <span className="badge badge-green">₱{totalCost} per day</span>
        </div>

        <div className="pill-tabs" style={{ marginTop: 12 }}>
          {DAYS.map((d) => (
            <button
              key={d}
              type="button"
              className={`pill-tab ${day === d ? 'active' : ''}`}
              onClick={() => setDay(d)}
            >
              {d}
            </button>
          ))}
        </div>
      </div>

      <div className="desktop-split">
        {/* Today's meals */}
        <div>
          <h2 className="font-display" style={{ fontSize: 16.5, fontWeight: 700, marginBottom: 10 }}>
            Today&apos;s meals
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {meals.map((meal) => (
              <button
                key={`${meal.slot}-${meal.title}`}
                type="button"
                onClick={() => setSelectedMeal(meal)}
                className="card card-pad"
                style={{
                  width: '100%',
                  textAlign: 'left',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 10,
                      background: '#F0F4F1',
                      color: '#1B5E3F',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <Sprout size={17} />
                  </div>
                  <div>
                    <div style={{ fontSize: 11.5, color: '#6C7D73', fontWeight: 500 }}>
                      {meal.slot} · ₱{meal.costPhp}
                    </div>
                    <div style={{ fontSize: 14.5, fontWeight: 700, color: '#17231C' }}>
                      {meal.title}
                    </div>
                    <div style={{ fontSize: 12, color: '#6C7D73' }}>{meal.nutrients}</div>
                  </div>
                </div>
                <ChevronRight size={17} color="#1B5E3F" />
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Local superfoods guide */}
          <div>
            <h2 className="font-display" style={{ fontSize: 16.5, fontWeight: 700, marginBottom: 10 }}>
              Local superfoods guide
            </h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {LOCAL_SUPERFOODS.map((food) => (
                <div
                  key={food.name}
                  className="card card-pad"
                  style={{ display: 'flex', alignItems: 'center', gap: 12 }}
                >
                  <div
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 10,
                      background: '#F0F4F1',
                      color: '#1B5E3F',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <Sprout size={17} />
                  </div>
                  <div>
                    <div style={{ fontSize: 11.5, color: '#6C7D73' }}>{food.category}</div>
                    <div style={{ fontSize: 14.5, fontWeight: 700 }}>{food.name}</div>
                    <div style={{ fontSize: 12, color: '#6C7D73' }}>{food.nutrients}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Feeding tip */}
          <div className="callout-warm">
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 14 }}>
              <Lightbulb size={16} /> Feeding tip
            </div>
            <p style={{ fontSize: 13, marginTop: 6, lineHeight: 1.5 }}>
              For children 6–8 months, start with 2–3 meals a day of thick porridge or mashed food.
              Increase meals as your child grows. Wash hands first.
            </p>
          </div>
        </div>
      </div>

      {/* Step-by-step Recipe Modal */}
      {selectedMeal && (
        <div className="modal-backdrop" onClick={() => setSelectedMeal(null)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
              <div>
                <span className="badge badge-green">{selectedMeal.slot} · ₱{selectedMeal.costPhp}</span>
                <h3 className="font-display" style={{ fontSize: 19, fontWeight: 700, marginTop: 8 }}>
                  {selectedMeal.title}
                </h3>
                <div style={{ fontSize: 12.5, color: '#6C7D73', marginTop: 2 }}>
                  Target age: {selectedMeal.targetAge} · {selectedMeal.nutrients}
                </div>
              </div>
              <button
                type="button"
                aria-label="Close recipe"
                onClick={() => setSelectedMeal(null)}
                style={{ border: 'none', background: 'transparent', color: '#4E5F55' }}
              >
                <X size={20} />
              </button>
            </div>

            <div className="callout-mint" style={{ marginTop: 14, padding: 12, fontSize: 12.5 }}>
              <strong>Pinggang Pinoy:</strong> Go ({selectedMeal.foodGroups.go}) · Grow ({selectedMeal.foodGroups.grow}) · Glow ({selectedMeal.foodGroups.glow})
            </div>

            <div style={{ marginTop: 14 }}>
              <div style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 6 }}>Ingredients</div>
              <ul style={{ paddingLeft: 18, fontSize: 13, color: '#4E5F55', display: 'flex', flexDirection: 'column', gap: 4 }}>
                {selectedMeal.ingredients.map((ing) => (
                  <li key={ing}>{ing}</li>
                ))}
              </ul>
            </div>

            <div style={{ marginTop: 14 }}>
              <div style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 6 }}>Step-by-step preparation</div>
              <ol style={{ paddingLeft: 18, fontSize: 13, color: '#4E5F55', display: 'flex', flexDirection: 'column', gap: 5 }}>
                {selectedMeal.steps.map((st) => (
                  <li key={st}>{st}</li>
                ))}
              </ol>
            </div>

            <button
              type="button"
              className="btn btn-primary btn-full"
              style={{ marginTop: 18 }}
              onClick={() => setSelectedMeal(null)}
            >
              Close guide
            </button>
          </div>
        </div>
      )}
    </MobileShell>
  );
}
