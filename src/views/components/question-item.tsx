import * as React from "react";
import { Button, Checkbox, Radio, RadioChangeEvent, Space } from "antd";
import { TMaterials, TQuestionItem, TSolutionItem } from "../types";
import { radioMap } from "../utils/constant";
import { setImg } from "../utils/setImg";
import { QuestionCollectionButton } from "./question-collection";
import { QuestionDiscussion } from "./question-discussion";
import { useSetting } from "../components/hooks";
import { normalizeChoice, parseChoiceIndexes } from "../../shared/answerChoice";

type QuestionRenderItem = TQuestionItem | TSolutionItem;

interface TQuestionItemProps {
  data: QuestionRenderItem[];
  materials: TMaterials[];
  index: number;
  disabled?: boolean;
  controlled?: boolean;
  showSolution?: boolean;
  onChange: (
    e: RadioChangeEvent,
    item: QuestionRenderItem,
    index: number,
  ) => void;
  questionNumberOffset?: number;
}

const createAnswerChangeEvent = (value: number | string) => {
  return { target: { value } } as RadioChangeEvent;
};

const getChoiceText = (choiceIndex: number) => {
  return radioMap[choiceIndex + 1] || String(choiceIndex + 1);
};

const getChoiceLabel = (
  choice: string | number | undefined,
  multiple: boolean,
) => {
  return parseChoiceIndexes(choice, multiple).map(getChoiceText).join("、");
};

const formatAnswerTime = (time?: number) => {
  if (!Number.isFinite(time) || time < 0) return;
  const hours = Math.floor(time / 3600);
  const minutes = Math.floor(time % 3600 / 60);
  const seconds = Math.floor(time % 60);
  return (hours ? `${hours}时` : "") + (minutes ? `${minutes}分` : "") +
    (seconds || (!hours && !minutes) ? `${seconds}秒` : "");
};

export const QuestionItem = (props: TQuestionItemProps) => {
  const {
    data = [],
    materials = [],
    onChange,
    index: _index,
    disabled = false,
    questionNumberOffset = 0,
  } = props;

  const [excludeMap, setExcludeMap] = React.useState<Record<string, boolean>>(
    {},
  );

  const { setting } = useSetting();

  return (
    <div>
      {/* {(materials || []).length > 0 && (
        <div
          key={index}
          dangerouslySetInnerHTML={{
            __html: setImg(materials?.[index]?.content),
          }}
        ></div>
      )} */}
      {data.map((ele: TSolutionItem, index: number) => {
        const isMultiple = ele.type === 2;
        const questionTypeText = isMultiple ? "多选题" : "单选题";
        const userChoice = ele?.userAnswer?.choice;
        const correctChoice = ele?.correctAnswer?.choice;
        const userChoiceLabel = getChoiceLabel(userChoice, isMultiple);
        const correctChoiceLabel = getChoiceLabel(correctChoice, isMultiple);
        const ratio = ele.meta?.correctRatio;
        const answerTime = userChoiceLabel && formatAnswerTime(ele.answerTime);
        const wrongChoiceLabel = getChoiceLabel(ele.meta?.mostWrongAnswer?.choice, isMultiple);
        const isCorrect = userChoice === correctChoice;

        return (
          <div key={ele.globalId || ele.id || index}>
            {(materials || []).length > 0 && (
              <div
                data-practice-content="material"
                key={index}
                dangerouslySetInnerHTML={{
                  __html: setImg(materials?.[index]?.content),
                }}
              ></div>
            )}
            <div className="question-item">
              <div className="question-heading">
                <span>{questionNumberOffset + index + 1}、{questionTypeText}</span>
                <QuestionCollectionButton question={ele} disabled={disabled} />
              </div>
              <div
                data-practice-content="stem"
                dangerouslySetInnerHTML={{
                  __html: setImg(ele.content),
                }}
              ></div>

              <div className="answer-item">
                {(ele.accessories || []).map((access, ind: number) => {
                  const groupKey = `${ele.globalId || ele.id || index}-${ind}`;
                  const groupStyle: React.CSSProperties = {
                    display: "flex",
                    flexDirection: "column",
                    // gap: 8,
                  };
                  const options = (access?.options || []).map(
                    (option, index2: number) => {
                      const newOption = setImg(option);
                      const key = `${index}-${ind}-${index2}`;
                      const excluded = excludeMap[key];

                      return (
                        <Space
                          key={key}
                          style={{ justifyContent: "space-between" }}
                        >
                          {isMultiple ? (
                            <Checkbox value={index2} disabled={disabled}>
                              <div
                                style={{
                                  textDecoration: excluded
                                    ? "line-through"
                                    : "",
                                }}
                              >
                                <span>{radioMap[index2 + 1]}、</span>
                                <span
                                  data-practice-content="option"
                                  dangerouslySetInnerHTML={{
                                    __html: newOption,
                                  }}
                                ></span>
                              </div>
                            </Checkbox>
                          ) : (
                            <Radio value={index2} disabled={disabled}>
                              <div
                                style={{
                                  textDecoration: excluded
                                    ? "line-through"
                                    : "",
                                }}
                              >
                                <span>{radioMap[index2 + 1]}、</span>
                                <span
                                  data-practice-content="option"
                                  dangerouslySetInnerHTML={{
                                    __html: newOption,
                                  }}
                                ></span>
                              </div>
                            </Radio>
                          )}
                          {setting.needLineThrough ? (
                            <Button
                              size="small"
                              disabled={disabled}
                              onClick={() => {
                                const key = `${index}-${ind}-${index2}`;
                                setExcludeMap((prev) => ({
                                  ...prev,
                                  [key]: excluded ? false : true,
                                }));
                              }}
                            >
                              {excluded ? "重置" : "排除"}
                            </Button>
                          ) : (
                            <></>
                          )}
                        </Space>
                      );
                    },
                  );

                  if (isMultiple) {
                    return (
                      <Checkbox.Group
                        key={groupKey}
                        style={groupStyle}
                        onChange={(checkedValues) => {
                          onChange(
                            createAnswerChangeEvent(
                              normalizeChoice(checkedValues, true),
                            ),
                            ele,
                            index,
                          );
                        }}
                        {...{ [props.controlled ? "value" : "defaultValue"]: parseChoiceIndexes(userChoice, true) }}
                      >
                        {options}
                      </Checkbox.Group>
                    );
                  }

                  return (
                    <Radio.Group
                      key={groupKey}
                      style={groupStyle}
                      onChange={(e) => {
                        onChange(e, ele, index);
                      }}
                      {...{ [props.controlled ? "value" : "defaultValue"]: parseChoiceIndexes(userChoice)[0] }}
                    >
                      {options}
                    </Radio.Group>
                  );
                })}
              </div>

              {props.showSolution && (
                <div className="solution-container">
                  <p className="solution-answer-stats">
                    {ele?.userAnswer?.choice !== undefined && (
                      <span
                        className={isCorrect ? "green" : "red"}
                      >
                        你的答案：{userChoiceLabel}
                      </span>
                    )}
                    <span className="green">
                      正确答案：{correctChoiceLabel}
                    </span>
                    {Number.isFinite(ratio) && ratio >= 0 && ratio <= 100 && (
                      <span className="green">全站正确率：{Math.round(ratio)}%</span>
                    )}
                    {answerTime && <span className="green">答题用时：{answerTime}</span>}
                    {wrongChoiceLabel && <span>易错项：{wrongChoiceLabel}</span>}
                  </p>
                  {ele.solution && (
                    <>
                      <div className="green" style={{ fontWeight: "bold" }}>解析：</div>
                      <div className="solution" dangerouslySetInnerHTML={{ __html: setImg(ele.solution) }} />
                    </>
                  )}
                  {ele.keypoints && ele.keypoints.length > 0 && (
                    <div className="keypoints">
                      <span className="keypoints-label">考点：</span>
                      {ele.keypoints.map((kp) => (
                        <Button
                          key={kp.id}
                          size="small"
                          type="dashed"
                          style={{ margin: "4px 4px 0 0" }}
                        >
                          {kp.name}
                        </Button>
                      ))}
                    </div>
                  )}
                  {ele.discussion && <QuestionDiscussion key={ele.discussion.targetId} target={ele.discussion} />}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
