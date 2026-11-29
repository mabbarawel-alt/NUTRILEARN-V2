'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, ChevronLeft, PlayCircle } from 'lucide-react';
import { MobileShell } from '@/components/MobileShell';
import { useNutri } from '@/lib/store';

function LessonDetailInner() {
  const searchParams = useSearchParams();
  const modId = searchParams.get('id') || 'mod-malnutrition';
  const { modules, lessonProgress, toggleModuleLessonComplete, markModuleCompleted } = useNutri();

  const [lang, setLang] = useState<'fil' | 'en'>('fil');
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [checkedQuiz, setCheckedQuiz] = useState(false);

  const mod = modules.find((m) => m.id === modId) || modules[0];
  const completedLessons = lessonProgress[mod.id] || [];
  const pct = mod.lessons.length
    ? Math.round((completedLessons.length / mod.lessons.length) * 100)
    : 0;

  return (
    <MobileShell role="parent">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Link
          href="/parent/"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
            fontSize: 13.5,
            fontWeight: 600,
            color: '#1B5E3F',
          }}
        >
          <ChevronLeft size={16} /> Back to Home
        </Link>

        <div className="pill-tabs">
          <button
            type="button"
            className={`pill-tab ${lang === 'fil' ? 'active' : ''}`}
            onClick={() => setLang('fil')}
            style={{ minHeight: 28, padding: '2px 10px', fontSize: 12 }}
          >
            Filipino
          </button>
          <button
            type="button"
            className={`pill-tab ${lang === 'en' ? 'active' : ''}`}
            onClick={() => setLang('en')}
            style={{ minHeight: 28, padding: '2px 10px', fontSize: 12 }}
          >
            English
          </button>
        </div>
      </div>

      <div className="desktop-split">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="card" style={{ overflow: 'hidden' }}>
            {mod.image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={mod.image}
                alt={mod.title}
                style={{ width: '100%', height: 170, objectFit: 'cover', display: 'block' }}
              />
            )}
            <div className="card-pad">
              <div className="eyebrow" style={{ color: '#1B5E3F' }}>
                {mod.number} · {mod.duration}
              </div>
              <h1 className="page-title" style={{ fontSize: 22, marginTop: 4 }}>
                {mod.title}
              </h1>
              <p className="page-subtitle">{mod.description}</p>

              <div style={{ marginTop: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                  <span style={{ fontWeight: 600, color: '#4E5F55' }}>Module progress</span>
                  <span style={{ fontWeight: 700, color: '#1B5E3F' }}>{pct}%</span>
                </div>
                <div className="progress-track">
                  <div className="progress-fill" style={{ width: `${pct}%` }} />
                </div>
              </div>
            </div>
          </div>

          {/* Lessons */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {mod.lessons.map((lesson, idx) => {
              const done = completedLessons.includes(lesson.title);
              const title = lang === 'fil' && lesson.titleFil ? lesson.titleFil : lesson.title;
              const body = lang === 'fil' && lesson.contentFil ? lesson.contentFil : lesson.content;
              return (
                <div key={lesson.title} className="card card-pad">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                    <div>
                      <div className="eyebrow" style={{ color: '#6C7D73' }}>
                        Lesson {String(idx + 1).padStart(2, '0')}
                      </div>
                      <div style={{ fontWeight: 700, fontSize: 15, marginTop: 2 }}>{title}</div>
                    </div>
                    {done && (
                      <span className="badge badge-green">
                        <CheckCircle2 size={12} /> Done
                      </span>
                    )}
                  </div>
                  <p style={{ fontSize: 13.5, color: '#4E5F55', marginTop: 8 }}>{body}</p>
                  <button
                    type="button"
                    onClick={() => toggleModuleLessonComplete(mod.id, lesson.title)}
                    className={`btn btn-sm btn-full ${done ? 'btn-outline' : 'btn-soft'}`}
                    style={{ marginTop: 12 }}
                  >
                    {done ? 'Completed (Tap to undo)' : 'Mark lesson read'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {mod.feedingGuide && (
            <div className="callout-mint">
              <div style={{ fontWeight: 700, fontSize: 13 }}>Health Worker Tip</div>
              <p style={{ fontSize: 13, marginTop: 4 }}>{mod.feedingGuide}</p>
              {mod.recommendedFoods && (
                <div style={{ fontSize: 12, marginTop: 6, color: '#1B5E3F', fontWeight: 600 }}>
                  Local foods: {mod.recommendedFoods}
                </div>
              )}
            </div>
          )}

          {/* Health Worker Video Explanation */}
          <div className="card card-pad">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 14, marginBottom: 8 }}>
              <PlayCircle size={17} color="#1B5E3F" />
              <span>Health worker video guide</span>
            </div>
            <video
              controls
              preload="metadata"
              style={{ width: '100%', borderRadius: 10, background: '#17231C', maxHeight: 220 }}
              poster={mod.image}
            >
              <source src="/video/1018.mp4" type="video/mp4" />
            </video>
          </div>

          {/* Review Quiz */}
          {mod.quiz && mod.quiz.length > 0 && (
            <div className="card card-pad">
              <h2 className="font-display" style={{ fontSize: 17, fontWeight: 700, marginBottom: 10 }}>
                Quick review check
              </h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {mod.quiz.map((q) => {
                  const chosen = answers[q.id];
                  const qText = lang === 'fil' && q.questionFil ? q.questionFil : q.question;
                  return (
                    <div key={q.id}>
                      <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 8 }}>{qText}</div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {q.options.map((opt, oIdx) => {
                          const selected = chosen === oIdx;
                          return (
                            <button
                              key={oIdx}
                              type="button"
                              onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: oIdx }))}
                              style={{
                                textAlign: 'left',
                                padding: '10px 12px',
                                borderRadius: 10,
                                border: selected ? '1.5px solid #1B5E3F' : '1px solid #D6E0DA',
                                background: selected ? '#E6F4EC' : '#FFFFFF',
                                fontSize: 13.5,
                                fontWeight: selected ? 600 : 400,
                              }}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                      {checkedQuiz && (
                        <div
                          className={chosen === q.answerIndex ? 'callout-mint' : 'callout-warm'}
                          style={{ marginTop: 8, fontSize: 12.5, padding: '8px 10px' }}
                        >
                          <strong>{chosen === q.answerIndex ? 'Correct: ' : 'Review: '}</strong>
                          {q.explanation}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              <button
                type="button"
                className="btn btn-primary btn-full"
                style={{ marginTop: 14 }}
                onClick={() => {
                  setCheckedQuiz(true);
                  markModuleCompleted(mod.id);
                }}
              >
                Check answers &amp; complete module
              </button>
            </div>
          )}

          <Link href="/parent/try-at-home/" className="btn btn-soft btn-full">
            Proceed to &ldquo;Try It at Home&rdquo; Activity
          </Link>
        </div>
      </div>
    </MobileShell>
  );
}

export default function ParentLessonPage() {
  return (
    <Suspense fallback={<div style={{ padding: 32, textAlign: 'center' }}>Loading lesson...</div>}>
      <LessonDetailInner />
    </Suspense>
  );
}
